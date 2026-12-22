import Ball from '../../models/Ball.js';
import BallArchive from '../../models/BallArchive.js';
import Match from '../../models/Match.js';
import Prediction from '../../models/Prediction.js';
import { MATCH_STATUS } from '../cricket/constants.js';
import { decodeArchiveDocument } from '../ballArchive.js';
import {
  calculatePredictionPoints,
  getBucketForRuns,
  PREDICTION_BUCKETS,
  PREDICTION_POINTS,
  PREDICTION_STATUS,
} from './predictionScoring.js';

/**
 * Settles all pending predictions for one completed (or mid-over ended) over
 * using set-based bulk updates (at most 3 queries — zero per-user queries).
 * Safe to invoke repeatedly or concurrently because only `status: 'pending'`
 * documents are modified.
 */
export const settleOverPredictions = async ({
  matchId,
  cycleId,
  innings,
  over,
  actualRuns,
  settledAt = new Date(),
  session = null,
}) => {
  const actualBucket = getBucketForRuns(actualRuns);
  let settledCount = 0;

  for (const predictedBucket of PREDICTION_BUCKETS) {
    const points = calculatePredictionPoints(predictedBucket, actualBucket);
    const result = await Prediction.updateMany(
      {
        matchId,
        cycleId,
        innings,
        over,
        bucket: predictedBucket,
        status: PREDICTION_STATUS.PENDING,
      },
      {
        $set: {
          status: PREDICTION_STATUS.SETTLED,
          actualRuns,
          actualBucket,
          points,
          settledAt,
        },
      },
      session ? { session } : {}
    );

    settledCount += result.modifiedCount ?? 0;
  }

  return {
    settledCount,
    actualRuns,
    actualBucket,
  };
};

/**
 * Voids all pending predictions for overs that will never start because their
 * innings ended early (all-out or successful chase).
 */
export const voidUnstartedOvers = async ({
  matchId,
  cycleId,
  innings,
  fromOver,
  settledAt = new Date(),
  session = null,
}) => {
  const result = await Prediction.updateMany(
    {
      matchId,
      cycleId,
      innings,
      over: { $gte: fromOver },
      status: PREDICTION_STATUS.PENDING,
    },
    {
      $set: {
        status: PREDICTION_STATUS.VOID,
        actualRuns: null,
        actualBucket: null,
        points: PREDICTION_POINTS.MISS,
        settledAt,
      },
    },
    session ? { session } : {}
  );

  return { voidedCount: result.modifiedCount ?? 0 };
};

/**
 * Settles (and voids never-started overs when an innings ends) based strictly
 * on the authoritative committed ball metadata preserved before state transitions.
 * No-op (zero DB queries) for non-terminal deliveries.
 */
export const settlePredictionsForDelivery = async (committed) => {
  const ball = committed?.ball || committed?.delivery;
  if (!ball || (!ball.isOverComplete && !ball.isInningsComplete)) {
    return { settledCount: 0, voidedCount: 0, skipped: true };
  }

  const settledAt = new Date();
  const actualRuns = ball.isOverComplete
    ? (ball.completedOverRuns ?? ball.overRuns)
    : ball.overRuns;

  const { settledCount } = await settleOverPredictions({
    matchId: ball.matchId,
    cycleId: ball.cycleId,
    innings: ball.inningsNumber,
    over: ball.overNumber,
    actualRuns,
    settledAt,
  });

  let voidedCount = 0;
  if (ball.isInningsComplete) {
    const voidResult = await voidUnstartedOvers({
      matchId: ball.matchId,
      cycleId: ball.cycleId,
      innings: ball.inningsNumber,
      fromOver: ball.overNumber + 1,
      settledAt,
    });
    voidedCount = voidResult.voidedCount;
  }

  return {
    settledCount,
    voidedCount,
    actualRuns,
    skipped: false,
  };
};

const findLastBallOfOver = async ({ matchId, cycleId, innings, over, archiveCache }) => {
  const hotLast = await Ball.findOne({
    matchId,
    cycleId,
    inningsNumber: innings,
    overNumber: over,
  })
    .sort({ seq: -1 })
    .lean();

  if (hotLast) {
    return hotLast;
  }

  const cacheKey = `${matchId}:${cycleId}`;
  if (!archiveCache.has(cacheKey)) {
    const archiveDoc = await BallArchive.findOne({ matchId, cycleId }).lean();
    if (archiveDoc) {
      const decoded = await decodeArchiveDocument(archiveDoc);
      archiveCache.set(cacheKey, decoded);
    } else {
      archiveCache.set(cacheKey, null);
    }
  }

  const archivedBalls = archiveCache.get(cacheKey);
  if (!archivedBalls || archivedBalls.length === 0) {
    return null;
  }

  for (let i = archivedBalls.length - 1; i >= 0; i -= 1) {
    const b = archivedBalls[i];
    if (b.inningsNumber === innings && b.overNumber === over) {
      return b;
    }
  }

  return null;
};

/**
 * Crash/restart recovery and retry sweep for any pending predictions whose
 * target over has already completed (or whose innings/cycle has already ended).
 * Safe to call repeatedly and on startup; bounded to pending overs only.
 */
export const recoverPendingPredictions = async (matchId = null) => {
  const filter = { status: PREDICTION_STATUS.PENDING };
  if (matchId) {
    filter.matchId = matchId;
  }

  const pendingGroups = await Prediction.aggregate([
    { $match: filter },
    {
      $group: {
        _id: {
          matchId: '$matchId',
          cycleId: '$cycleId',
          innings: '$innings',
          over: '$over',
        },
      },
    },
    { $limit: 500 },
  ]);

  if (pendingGroups.length === 0) {
    return { checkedGroups: 0, settledCount: 0, voidedCount: 0 };
  }

  const matchIds = [...new Set(pendingGroups.map((g) => g._id.matchId))];
  const matches = await Match.find({ matchId: { $in: matchIds } }).lean();
  const matchMap = new Map(matches.map((m) => [m.matchId, m]));
  const archiveCache = new Map();
  const settledAt = new Date();

  let settledCount = 0;
  let voidedCount = 0;

  for (const group of pendingGroups) {
    const { matchId: gMatchId, cycleId, innings, over } = group._id;
    const matchDoc = matchMap.get(gMatchId);
    if (!matchDoc) continue;

    const currentInnings = matchDoc.state?.currentInnings;
    const isPastCycle = cycleId < matchDoc.cycleId;
    const isMatchDone =
      matchDoc.status === MATCH_STATUS.COMPLETED ||
      matchDoc.state?.status === MATCH_STATUS.COMPLETED;
    const isInningsCompleted =
      isPastCycle ||
      isMatchDone ||
      Boolean(
        currentInnings && innings < currentInnings.inningsNumber
      );
    const isPastOverInCurrentInnings =
      !isInningsCompleted &&
      cycleId === matchDoc.cycleId &&
      Boolean(currentInnings) &&
      innings === currentInnings.inningsNumber &&
      over < currentInnings.currentOverNumber;

    if (!isInningsCompleted && !isPastOverInCurrentInnings) {
      continue;
    }

    const lastBall = await findLastBallOfOver({
      matchId: gMatchId,
      cycleId,
      innings,
      over,
      archiveCache,
    });

    if (lastBall) {
      const actualRuns = lastBall.isOverComplete
        ? (lastBall.completedOverRuns ?? lastBall.overRuns)
        : lastBall.overRuns;
      const res = await settleOverPredictions({
        matchId: gMatchId,
        cycleId,
        innings,
        over,
        actualRuns,
        settledAt,
      });
      settledCount += res.settledCount;
    } else if (isInningsCompleted) {
      const res = await voidUnstartedOvers({
        matchId: gMatchId,
        cycleId,
        innings,
        fromOver: over,
        settledAt,
      });
      voidedCount += res.voidedCount;
    }
  }

  return {
    checkedGroups: pendingGroups.length,
    settledCount,
    voidedCount,
  };
};

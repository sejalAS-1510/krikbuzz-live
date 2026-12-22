import mongoose from 'mongoose';
import Match from '../models/Match.js';
import Ball from '../models/Ball.js';
import { AppError } from '../utils/AppError.js';
import {
  MATCH_STATUS,
  applyDelivery,
  createInitialMatchState,
} from './cricket/index.js';

export const DEMO_MATCH_ID = 'demo';
export const CURRENT_CONFIG_VERSION = 1;

const normalizeMatchId = (matchId) => {
  if (typeof matchId !== 'string' || matchId.trim().length === 0) {
    throw new AppError('matchId must be a non-empty string.', 400);
  }
  return matchId.trim();
};

const assertNonNegativeInteger = (value, fieldName) => {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 0) {
    throw new AppError(`${fieldName} must be a non-negative integer.`, 400);
  }
};

const isDuplicateKeyError = (error) =>
  error?.code === 11000 || error?.cause?.code === 11000;

/**
 * Ensures the singleton public demo match document exists without overwriting
 * existing state across restarts or concurrent initialization requests.
 */
export const getOrCreateDemoMatch = async (configOverrides = {}) => {
  const initialState = createInitialMatchState({
    ...configOverrides,
    matchId: DEMO_MATCH_ID,
  });

  try {
    const match = await Match.findOneAndUpdate(
      { matchId: DEMO_MATCH_ID },
      {
        $setOnInsert: {
          matchId: DEMO_MATCH_ID,
          cycleId: 1,
          lastSeq: 0,
          configVersion: CURRENT_CONFIG_VERSION,
          status: initialState.status,
          state: initialState,
        },
      },
      {
        upsert: true,
        returnDocument: 'after',
        runValidators: true,
      }
    ).lean();

    return match;
  } catch (error) {
    // Under concurrent first-time initialization, a duplicate key error means
    // another request created the document first; return that authoritative doc.
    if (isDuplicateKeyError(error)) {
      const existing = await Match.findOne({ matchId: DEMO_MATCH_ID }).lean();
      if (existing) {
        return existing;
      }
    }
    throw error;
  }
};

/**
 * Returns the authoritative current match document or null if not found.
 */
export const getCurrentMatch = async (matchId = DEMO_MATCH_ID) => {
  const normalizedId = normalizeMatchId(matchId);
  return Match.findOne({ matchId: normalizedId }).lean();
};

/**
 * Atomically applies a deterministic delivery outcome using the pure scoring
 * engine, increments match.lastSeq, persists the compact Ball document, and
 * updates Match.state inside a single MongoDB transaction.
 *
 * Note: Distributed simulator ownership across multiple Node.js instances will
 * require separate leader-election/lease coordination in a future task.
 */
export const persistDelivery = async (matchId, outcome) => {
  const normalizedId = normalizeMatchId(matchId);
  const session = await mongoose.startSession();
  let committedResult = null;

  try {
    await session.withTransaction(
      async () => {
        committedResult = null;

        const matchDoc = await Match.findOne({ matchId: normalizedId }).session(session);
        if (!matchDoc) {
          throw new AppError(`Match "${normalizedId}" not found.`, 404);
        }

        // Pure scoring computation (no external side effects)
        const { state: nextState, delivery } = applyDelivery(matchDoc.state, outcome);
        const nextSeq = matchDoc.lastSeq + 1;

        // Optimistic concurrency guard prevents applying deliveries to stale state
        const updatedMatch = await Match.findOneAndUpdate(
          {
            _id: matchDoc._id,
            cycleId: matchDoc.cycleId,
            lastSeq: matchDoc.lastSeq,
          },
          {
            $set: {
              state: nextState,
              status: nextState.status,
              lastSeq: nextSeq,
            },
          },
          {
            session,
            returnDocument: 'after',
            runValidators: true,
          }
        );

        if (!updatedMatch) {
          throw new AppError('Concurrent match update conflict; delivery aborted.', 409);
        }

        const ballPayload = {
          matchId: normalizedId,
          cycleId: matchDoc.cycleId,
          seq: nextSeq,
          inningsNumber: delivery.inningsNumber,
          overNumber: delivery.overNumber,
          type: delivery.type,
          isLegalDelivery: delivery.isLegalDelivery,
          batterId: delivery.batterId,
          bowlerId: delivery.bowlerId,
          batRuns: delivery.batRuns,
          extraRuns: delivery.extraRuns,
          totalRuns: delivery.totalRuns,
          isWicket: delivery.isWicket,
          dismissal: delivery.dismissal,
          isFreeHit: delivery.isFreeHit,
          grantsFreeHit: delivery.grantsFreeHit,
          scoreAfter: delivery.scoreAfter,
          wicketsAfter: delivery.wicketsAfter,
          legalBallsAfter: delivery.legalBallsAfter,
          oversAfter: delivery.oversAfter,
          runRateAfter: delivery.runRateAfter,
          overRuns: delivery.overRuns,
          completedOverRuns: delivery.completedOverRuns,
          isOverComplete: delivery.isOverComplete,
          isInningsComplete: delivery.isInningsComplete,
          isMatchComplete: delivery.isMatchComplete,
          commentary: null,
          timestamp: new Date(),
        };

        const [createdBall] = await Ball.create([ballPayload], { session });

        committedResult = {
          match: updatedMatch.toObject(),
          ball: createdBall.toObject(),
          delivery: {
            ...delivery,
            cycleId: matchDoc.cycleId,
            seq: nextSeq,
            timestamp: createdBall.timestamp,
          },
        };
      },
      {
        readConcern: { level: 'majority' },
        writeConcern: { w: 'majority' },
      }
    );

    if (!committedResult) {
      throw new AppError('Delivery transaction did not produce a committed result.', 500);
    }

    return committedResult;
  } finally {
    await session.endSession();
  }
};

/**
 * Retrieves deliveries strictly after `since` (optionally bounded by `options.maxSeq`)
 * ordered ascending by `seq`, spanning across match cycles without truncation.
 */
export const getBallsSince = async (matchId, since = 0, options = {}) => {
  const normalizedId = normalizeMatchId(matchId);
  assertNonNegativeInteger(since, 'since');

  const query = {
    matchId: normalizedId,
    seq: { $gt: since },
  };

  if (options && options.maxSeq !== undefined && options.maxSeq !== null) {
    assertNonNegativeInteger(options.maxSeq, 'maxSeq');
    if (options.maxSeq <= since) {
      return [];
    }
    query.seq.$lte = options.maxSeq;
  }

  return Ball.find(query).sort({ seq: 1 }).lean();
};

/**
 * Explicitly starts the next match cycle after the current cycle has completed.
 * Preserves historical Ball documents, increments cycleId, keeps matchId and
 * lastSeq monotonic, and rejects premature or duplicate resets.
 */
export const startNextCycle = async (matchId = DEMO_MATCH_ID, configOverrides = {}) => {
  const normalizedId = normalizeMatchId(matchId);
  const session = await mongoose.startSession();
  let committedMatch = null;

  try {
    await session.withTransaction(
      async () => {
        committedMatch = null;

        const matchDoc = await Match.findOne({ matchId: normalizedId }).session(session);
        if (!matchDoc) {
          throw new AppError(`Match "${normalizedId}" not found.`, 404);
        }

        if (
          matchDoc.status !== MATCH_STATUS.COMPLETED ||
          matchDoc.state?.status !== MATCH_STATUS.COMPLETED
        ) {
          throw new AppError('Cannot start next cycle: current match is not completed.', 409);
        }

        const freshState = createInitialMatchState({
          ...configOverrides,
          matchId: normalizedId,
        });
        const nextCycleId = matchDoc.cycleId + 1;

        const updatedMatch = await Match.findOneAndUpdate(
          {
            _id: matchDoc._id,
            cycleId: matchDoc.cycleId,
            status: MATCH_STATUS.COMPLETED,
          },
          {
            $set: {
              cycleId: nextCycleId,
              status: freshState.status,
              state: freshState,
            },
          },
          {
            session,
            returnDocument: 'after',
            runValidators: true,
          }
        );

        if (!updatedMatch) {
          throw new AppError('Match cycle reset conflicted with another update.', 409);
        }

        committedMatch = updatedMatch.toObject();
      },
      {
        readConcern: { level: 'majority' },
        writeConcern: { w: 'majority' },
      }
    );

    if (!committedMatch) {
      throw new AppError('Cycle reset transaction did not commit.', 500);
    }

    return committedMatch;
  } finally {
    await session.endSession();
  }
};

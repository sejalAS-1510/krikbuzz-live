import crypto from 'node:crypto';
import http from 'node:http';
import mongoose from 'mongoose';
import request from 'supertest';
import WebSocket from 'ws';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import app from '../src/app.js';
import Match from '../src/models/Match.js';
import Ball from '../src/models/Ball.js';
import InningsSummary from '../src/models/InningsSummary.js';
import {
  DEMO_MATCH_ID,
  getOrCreateDemoMatch,
  persistDelivery,
  startNextCycle,
} from '../src/services/matchPersistence.js';
import { MatchSimulator, demoSimulator } from '../src/services/matchSimulator.js';
import { createWebSocketGateway } from '../src/websocket/wsServer.js';
import {
  InningsSummaryWorker,
  estimateDailyInningsSummaryNeurons,
  extractInningsFacts,
  inningsSummaryWorker,
  validateInningsSummaryOutput,
} from '../src/services/ai/inningsSummaryService.js';
import { buildSyntheticFixtures } from '../src/scripts/verifyInningsSummary.js';

let replSet;
let httpServer;
let baseUrl;
let wsBaseUrl;
let wsGateway;
let origJwt;

const playDeliveries = async (outcomes) => {
  let last = null;
  for (const outcome of outcomes) {
    last = await persistDelivery(DEMO_MATCH_ID, outcome);
    if (last.match.status === 'completed') break;
  }
  return last;
};

beforeAll(async () => {
  origJwt = process.env.JWT_SECRET;
  process.env.JWT_SECRET = crypto.randomBytes(32).toString('hex');

  replSet = await MongoMemoryReplSet.create({
    replSet: { count: 1, storageEngine: 'wiredTiger' },
    binary: { version: '8.0.15' },
  });
  await mongoose.connect(replSet.getUri(), { dbName: 'krikbuzz_live_summary_test' });
  await Promise.all([
    Match.syncIndexes(),
    Ball.syncIndexes(),
    InningsSummary.syncIndexes(),
  ]);

  httpServer = http.createServer(app);
  wsGateway = createWebSocketGateway({
    server: httpServer,
    simulator: demoSimulator,
    heartbeatIntervalMs: 60000,
  });
  await new Promise((r) => httpServer.listen(0, '127.0.0.1', r));
  const port = httpServer.address().port;
  baseUrl = `http://127.0.0.1:${port}`;
  wsBaseUrl = `ws://127.0.0.1:${port}`;
});

beforeEach(async () => {
  vi.restoreAllMocks();
  await InningsSummary.deleteMany({});
  await Ball.deleteMany({});
  await Match.deleteMany({});
  await getOrCreateDemoMatch({ oversPerInnings: 2 });
});

afterAll(async () => {
  await inningsSummaryWorker.stop();
  await wsGateway.close();
  await new Promise((r) => httpServer.close(r));
  await mongoose.disconnect();
  if (replSet) await replSet.stop();
  if (origJwt === undefined) delete process.env.JWT_SECRET;
  else process.env.JWT_SECRET = origJwt;
});

describe('G2 — Deterministic Innings Facts & Grounding Validator', () => {
  it('extracts at least 3 distinct authoritative highlights for normal, low-scoring, all-out, and early chase innings', async () => {
    // Low-scoring wicketless 1st innings (all dots!)
    const inn1End = await playDeliveries(Array.from({ length: 12 }, () => ({ type: 'dot' })));
    const inn1Balls = await Ball.find({ matchId: DEMO_MATCH_ID, inningsNumber: 1 }).lean();
    const lowFacts = extractInningsFacts(inn1End.match, 1, inn1Balls);
    expect(lowFacts.totalRuns).toBe(0);
    expect(lowFacts.candidates.length).toBeGreaterThanOrEqual(3);
    const lowIds = new Set(lowFacts.candidates.map((c) => c.id));
    expect(lowIds.size).toBe(lowFacts.candidates.length);

    // Early chase in 2nd innings (single 1 finishes chasing target 1!)
    const chaseEnd = await playDeliveries([{ type: 'runs', runs: 1 }]);
    const inn2Balls = await Ball.find({ matchId: DEMO_MATCH_ID, inningsNumber: 2 }).lean();
    const chaseFacts = extractInningsFacts(chaseEnd.match, 2, inn2Balls);
    expect(chaseFacts.totalRuns).toBe(1);
    expect(chaseFacts.resultSummary).toBeTruthy();
    expect(chaseFacts.candidates.length).toBeGreaterThanOrEqual(3);
  });

  it('accepts valid 3-highlight JSON and rejects duplicates, unknown IDs, fabricated numbers, speculative text, and uninvolved players', async () => {
    const inn1 = await playDeliveries(
      Array.from({ length: 12 }, (_, i) =>
        i === 2 ? { type: 'wicket', dismissalType: 'bowled' } : { type: 'runs', runs: i % 3 === 0 ? 4 : 1 }
      )
    );
    const balls = await Ball.find({ matchId: DEMO_MATCH_ID, inningsNumber: 1 }).lean();
    const facts = extractInningsFacts(inn1.match, 1, balls);
    const pick3 = facts.candidates.slice(0, 3).map((c) => c.id);

    const validJson = JSON.stringify({
      summary: `${facts.battingTeamName} posted ${facts.totalRuns}/${facts.wickets} in ${facts.overs} overs during the first innings.`,
      highlightIds: pick3,
    });
    const ok = validateInningsSummaryOutput(validJson, facts);
    expect(ok.valid).toBe(true);
    expect(ok.highlights).toHaveLength(3);
    // Highlights come strictly from server-rendered candidate strings
    expect(ok.highlights).toEqual(facts.candidates.slice(0, 3).map((c) => c.text));

    // Reject duplicate IDs
    expect(
      validateInningsSummaryOutput(
        JSON.stringify({ summary: 'Valid summary for the first innings total.', highlightIds: [pick3[0], pick3[0], pick3[1]] }),
        facts
      )
    ).toMatchObject({ valid: false, reason: 'invalid_highlight_id' });

    // Reject wrong count
    expect(
      validateInningsSummaryOutput(
        JSON.stringify({ summary: 'Valid summary for the first innings total.', highlightIds: [pick3[0], pick3[1]] }),
        facts
      )
    ).toMatchObject({ valid: false, reason: 'invalid_highlight_count' });

    // Reject fabricated number
    expect(
      validateInningsSummaryOutput(
        JSON.stringify({
          summary: `${facts.battingTeamName} hammered 99 runs in a rapid innings total.`,
          highlightIds: pick3,
        }),
        facts
      )
    ).toMatchObject({ valid: false, reason: 'ungrounded_number' });

    // Reject speculative text
    expect(
      validateInningsSummaryOutput(
        JSON.stringify({
          summary: `${facts.battingTeamName} finished strongly and will win the next match easily.`,
          highlightIds: pick3,
        }),
        facts
      )
    ).toMatchObject({ valid: false, reason: 'speculative_content' });

    // Reject uninvolved squad player
    const participatedLower = new Set(facts.participatedPlayers.map((n) => n.toLowerCase()));
    const uninvolved = facts.allSquadNames.find((n) => !participatedLower.has(n.toLowerCase()));
    if (uninvolved) {
      expect(
        validateInningsSummaryOutput(
          JSON.stringify({
            summary: `${uninvolved} led the batting effort in the completed innings.`,
            highlightIds: pick3,
          }),
          facts
        )
      ).toMatchObject({ valid: false, reason: 'uninvolved_player' });
    }

    // Daily neuron estimate math
    const est = estimateDailyInningsSummaryNeurons({ promptTokens: 200, completionTokens: 60 }, 1152);
    expect(est.estimatedDailyNeurons).toBeGreaterThan(0);
    expect(est.percentOfFreeTier).toBeLessThan(15);
  });

  it('constructs all 4 verifyInningsSummary synthetic fixtures cleanly with accurate legal-ball and completion rules', () => {
    const fixtures = buildSyntheticFixtures();
    expect(fixtures.map((f) => f.name)).toEqual([
      'normal_first_innings',
      'low_scoring_first_innings',
      'all_out_first_innings',
      'early_chase_second_innings',
    ]);

    const [normal, lowScoring, allOut, earlyChase] = fixtures;

    // Normal 1st innings includes 1 wide + 1 no-ball -> 32 total deliveries for 30 legal balls
    expect(normal.stats.illegalDeliveries).toBe(2);
    expect(normal.stats.legalBalls).toBe(30);
    expect(normal.stats.totalDeliveries).toBe(32);
    expect(normal.stats.overs).toBe('5.0');
    expect(normal.stats.status).toBe('completed');
    expect(normal.stats.extrasTotal).toBe(2);

    // Low-scoring 1st innings completes 30 legal balls with 4 wickets
    expect(lowScoring.stats.legalBalls).toBe(30);
    expect(lowScoring.stats.wickets).toBe(4);
    expect(lowScoring.stats.overs).toBe('5.0');
    expect(lowScoring.stats.status).toBe('completed');

    // All-out 1st innings ends at 10 wickets before 30 legal balls
    expect(allOut.stats.wickets).toBe(10);
    expect(allOut.stats.legalBalls).toBeLessThan(30);
    expect(allOut.stats.status).toBe('completed');

    // Early chase completes match before 30 legal balls in innings 2
    expect(earlyChase.inningsNumber).toBe(2);
    expect(earlyChase.stats.matchStatus).toBe('completed');
    expect(earlyChase.stats.legalBalls).toBeLessThan(30);
    expect(earlyChase.stats.runs).toBeGreaterThanOrEqual(earlyChase.stats.target);
    expect(earlyChase.stats.resultSummary).toBeTruthy();

    // Every fixture produces >= 3 distinct authoritative candidate highlights after innings transition
    for (const fixture of fixtures) {
      const facts = extractInningsFacts(fixture.matchDoc, fixture.inningsNumber, fixture.balls);
      expect(facts).not.toBeNull();
      expect(facts.candidates.length).toBeGreaterThanOrEqual(3);
      expect(new Set(facts.candidates.map((c) => c.id)).size).toBe(facts.candidates.length);
    }
  });
});

describe('G2 — Persistence, Deduplication, Failure Isolation & Real-Time API/WS', () => {
  it('persists one summary per innings, prevents duplicate generation, recovers previous-cycle inn 2, and handles provider failure cleanly', async () => {
    const aiMock = vi.fn(async ({ messages }) => {
      const userContent = messages[1].content;
      const ids = [...userContent.matchAll(/^- ([a-z_]+):/gm)].map((m) => m[1]).slice(0, 3);
      return {
        text: JSON.stringify({
          summary: 'A solid completed innings with steady scoring and disciplined bowling.',
          highlightIds: ids,
        }),
        usage: { promptTokens: 180, completionTokens: 50, totalTokens: 230 },
        model: '@cf/ibm-granite/granite-4.0-h-micro',
      };
    });

    const worker = new InningsSummaryWorker({
      aiRunner: aiMock,
      isConfigured: () => true,
      maxRetries: 1,
    });

    // Complete cycle 1 (inn 1 + inn 2)
    const inn1 = await playDeliveries(Array.from({ length: 12 }, () => ({ type: 'runs', runs: 1 })));
    const s1 = await worker.generateNow(inn1.match, 1);
    const s1Dup = await worker.generateNow(inn1.match, 1);
    expect(s1.status).toBe('ready');
    expect(s1.highlights).toHaveLength(3);
    expect(s1Dup._id.toString()).toBe(s1._id.toString());
    expect(aiMock).toHaveBeenCalledTimes(1); // Duplicate prevented!

    const inn2 = await playDeliveries(Array.from({ length: 6 }, () => ({ type: 'runs', runs: 4 })));
    const s2 = await worker.generateNow(inn2.match, 2);
    expect(s2.status).toBe('ready');
    expect(aiMock).toHaveBeenCalledTimes(2);

    // Roll over to cycle 2 — previousMatchSummary must still expose cycle 1 inn 2!
    await startNextCycle(DEMO_MATCH_ID, { oversPerInnings: 2 });
    const res = await request(app).get('/api/matches/demo/summaries');
    expect(res.status).toBe(200);
    expect(res.body.cycleId).toBe(2);
    expect(res.body.summaries).toEqual([]);
    expect(res.body.previousMatchSummary).not.toBeNull();
    expect(res.body.previousMatchSummary.cycleId).toBe(1);
    expect(res.body.previousMatchSummary.inningsNumber).toBe(2);
    expect(res.body.previousMatchSummary.highlights).toHaveLength(3);

    // Provider failure -> bounded retry, saves status='failed', NEVER stores fake AI summary
    const failMock = vi.fn(async () => {
      const err = new Error('timeout');
      err.aiReason = 'timeout';
      throw err;
    });
    const failWorker = new InningsSummaryWorker({
      aiRunner: failMock,
      isConfigured: () => true,
      maxRetries: 1,
    });
    const c2Inn1 = await playDeliveries(Array.from({ length: 12 }, () => ({ type: 'dot' })));
    const failed = await failWorker.generateNow(c2Inn1.match, 1);
    expect(failMock).toHaveBeenCalledTimes(2); // 1 initial + 1 retry
    expect(failed.status).toBe('failed');
    expect(failed.summary).toBeNull();
    expect(failed.highlights).toEqual([]);
  });

  it('broadcasts innings_summary over WebSocket without altering ball.seq or live ball payloads', async () => {
    const ws = new WebSocket(`${wsBaseUrl}/ws?matchId=demo&since=0`);
    const received = [];
    ws.on('message', (d) => received.push(JSON.parse(d.toString('utf8'))));
    await new Promise((r) => ws.once('open', r));
    await new Promise((r) => setTimeout(r, 80));

    // Emit a ready summary directly via the singleton event emitter (same path as worker)
    inningsSummaryWorker.emitSummary({
      matchId: DEMO_MATCH_ID,
      cycleId: 1,
      inningsNumber: 1,
      status: 'ready',
      summary: 'Mumbai Mavericks finished strongly in the first innings.',
      highlights: ['Fact 1.', 'Fact 2.', 'Fact 3.'],
      model: '@cf/ibm-granite/granite-4.0-h-micro',
      generatedAt: new Date().toISOString(),
    });

    // Deliver a live ball afterward and confirm seq is strictly 1 and carries NO summary data
    const b1 = await persistDelivery(DEMO_MATCH_ID, { type: 'runs', runs: 4 });
    demoSimulator.emitDelivery(b1);

    const deadline = Date.now() + 4000;
    while (received.length < 2 && Date.now() < deadline) {
      await new Promise((r) => setTimeout(r, 25));
    }

    const summaryEvent = received.find((m) => m.type === 'innings_summary');
    const ballEvent = received.find((m) => m.type === 'ball');
    expect(summaryEvent).toBeDefined();
    expect(summaryEvent.status).toBe('ready');
    expect(summaryEvent.highlights).toHaveLength(3);
    expect(ballEvent.seq).toBe(1);
    expect(ballEvent.inningsSummary).toBeUndefined();

    ws.close();
  });
});

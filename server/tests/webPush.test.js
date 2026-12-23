import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import bcrypt from 'bcrypt';
import mongoose from 'mongoose';
import request from 'supertest';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import app from '../src/app.js';
import User from '../src/models/User.js';
import Match from '../src/models/Match.js';
import Ball from '../src/models/Ball.js';
import PushSubscription from '../src/models/PushSubscription.js';
import { getOrCreateDemoMatch, persistDelivery, DEMO_MATCH_ID } from '../src/services/matchPersistence.js';
import {
  isTrustedPushEndpoint,
  validatePushSubscribePayload,
} from '../src/services/push/pushValidation.js';
import {
  WicketPushService,
  buildWicketNotificationPayload,
  wicketPushService,
} from '../src/services/push/wicketPushService.js';
import { signAuthToken } from '../src/utils/jwt.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const clientSwPath = path.resolve(__dirname, '../../client/sw.js');

const DUMMY_VAPID = {
  publicKey: `B${'A'.repeat(86)}`, // Dummy format-only public key for isolated mocked tests
  privateKey: 'p'.repeat(43),
  subject: 'mailto:test-only@example.com',
};

const makeSub = (suffix = '1', host = 'fcm.googleapis.com') => ({
  endpoint: `https://${host}/fcm/send/device-${suffix}`,
  keys: {
    p256dh: 'B'.repeat(87),
    auth: 'A'.repeat(22),
  },
});

let replSet;
let fanA;
let fanB;
let tokenA;
let tokenB;
let origJwt;
let origVapidPub;
let origVapidPriv;
let origVapidSub;

beforeAll(async () => {
  origJwt = process.env.JWT_SECRET;
  origVapidPub = process.env.VAPID_PUBLIC_KEY;
  origVapidPriv = process.env.VAPID_PRIVATE_KEY;
  origVapidSub = process.env.VAPID_SUBJECT;
  process.env.JWT_SECRET = crypto.randomBytes(32).toString('hex');

  replSet = await MongoMemoryReplSet.create({
    replSet: { count: 1, storageEngine: 'wiredTiger' },
    binary: { version: '8.0.15' },
  });
  await mongoose.connect(replSet.getUri(), { dbName: 'krikbuzz_live_push_test' });
  await Promise.all([
    User.syncIndexes(),
    Match.syncIndexes(),
    Ball.syncIndexes(),
    PushSubscription.syncIndexes(),
  ]);
});

beforeEach(async () => {
  vi.restoreAllMocks();
  await PushSubscription.deleteMany({});
  await Ball.deleteMany({});
  await Match.deleteMany({});
  await User.deleteMany({});

  const hash = await bcrypt.hash('TestPass123!', 4);
  fanA = await User.create({ name: 'Fan One', email: 'fan1@example.com', password: hash, role: 'fan' });
  fanB = await User.create({ name: 'Fan Two', email: 'fan2@example.com', password: hash, role: 'fan' });
  tokenA = signAuthToken(fanA);
  tokenB = signAuthToken(fanB);
  await getOrCreateDemoMatch();
});

afterAll(async () => {
  await mongoose.disconnect();
  if (replSet) await replSet.stop();
  if (origJwt === undefined) delete process.env.JWT_SECRET;
  else process.env.JWT_SECRET = origJwt;
  if (origVapidPub === undefined) delete process.env.VAPID_PUBLIC_KEY;
  else process.env.VAPID_PUBLIC_KEY = origVapidPub;
  if (origVapidPriv === undefined) delete process.env.VAPID_PRIVATE_KEY;
  else process.env.VAPID_PRIVATE_KEY = origVapidPriv;
  if (origVapidSub === undefined) delete process.env.VAPID_SUBJECT;
  else process.env.VAPID_SUBJECT = origVapidSub;
});

describe('Task 27 — Web Push Validation & SSRF Protection', () => {
  it('accepts trusted HTTPS push endpoints and rejects private/local/untrusted URLs', () => {
    expect(isTrustedPushEndpoint('https://fcm.googleapis.com/fcm/send/abc')).toBe(true);
    expect(isTrustedPushEndpoint('https://updates.push.services.mozilla.com/wpush/v2/abc')).toBe(true);
    expect(isTrustedPushEndpoint('https://web.push.apple.com/abc')).toBe(true);
    expect(isTrustedPushEndpoint('https://wns2-bl2p.notify.windows.com/w/?token=abc')).toBe(true);

    // Reject SSRF & non-HTTPS targets
    expect(isTrustedPushEndpoint('http://fcm.googleapis.com/fcm/send/abc')).toBe(false);
    expect(isTrustedPushEndpoint('https://localhost/push')).toBe(false);
    expect(isTrustedPushEndpoint('https://127.0.0.1/push')).toBe(false);
    expect(isTrustedPushEndpoint('https://10.0.0.1/push')).toBe(false);
    expect(isTrustedPushEndpoint('https://169.254.169.254/latest/meta-data')).toBe(false);
    expect(isTrustedPushEndpoint('https://[::1]/push')).toBe(false);
    expect(isTrustedPushEndpoint('https://evil.example.com/push')).toBe(false);
    expect(isTrustedPushEndpoint('https://user:pass@fcm.googleapis.com/fcm/send/abc')).toBe(false);
    expect(isTrustedPushEndpoint('https://fcm.googleapis.com:8443/fcm/send/abc')).toBe(false);
  });

  it('rejects malformed keys and untrusted endpoints in subscribe payloads', () => {
    expect(() =>
      validatePushSubscribePayload({ matchId: 'demo', subscription: { endpoint: 'https://evil.example.com/a', keys: { p256dh: 'B'.repeat(87), auth: 'A'.repeat(22) } } })
    ).toThrow(/not from a supported push service/i);

    expect(() =>
      validatePushSubscribePayload({ matchId: 'demo', subscription: { endpoint: 'https://fcm.googleapis.com/fcm/send/a', keys: { p256dh: 'short', auth: 'A'.repeat(22) } } })
    ).toThrow(/p256dh/i);

    expect(() =>
      validatePushSubscribePayload({ matchId: 'demo', subscription: { endpoint: 'https://fcm.googleapis.com/fcm/send/a', keys: { p256dh: 'B'.repeat(87), auth: 'bad!' } } })
    ).toThrow(/auth/i);
  });
});

describe('Task 27 — Web Push REST API & Isolation', () => {
  it('exposes public key only when configured and handles missing config cleanly without leaking secrets', async () => {
    vi.spyOn(wicketPushService, 'getPublicKeyInfo').mockReturnValueOnce({
      enabled: false,
      publicKey: null,
    });
    const disabledRes = await request(app).get('/api/push/public-key');
    expect(disabledRes.status).toBe(200);
    expect(disabledRes.headers['cache-control']).toBe('no-store');
    expect(disabledRes.body).toEqual({ enabled: false, publicKey: null });

    vi.spyOn(wicketPushService, 'getPublicKeyInfo').mockReturnValueOnce({
      enabled: true,
      publicKey: DUMMY_VAPID.publicKey,
    });
    const enabledRes = await request(app).get('/api/push/public-key');
    expect(enabledRes.status).toBe(200);
    expect(enabledRes.body).toEqual({ enabled: true, publicKey: DUMMY_VAPID.publicKey });
    expect(JSON.stringify(enabledRes.body)).not.toContain('privateKey');
    expect(JSON.stringify(enabledRes.body)).not.toContain(DUMMY_VAPID.privateKey);
  });

  it('requires auth, rejects unconfigured server (503), deduplicates per device, supports multi-device, and isolates users', async () => {
    // Missing auth -> 401
    const unauth = await request(app).post('/api/push/subscriptions').send({
      matchId: 'demo',
      subscription: makeSub('u1'),
    });
    expect(unauth.status).toBe(401);

    // Server unconfigured -> 503
    vi.spyOn(wicketPushService, 'getPublicKeyInfo').mockReturnValue({
      enabled: false,
      publicKey: null,
    });
    const unconf = await request(app)
      .post('/api/push/subscriptions')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ matchId: 'demo', subscription: makeSub('u1') });
    expect(unconf.status).toBe(503);

    // Now mock configured VAPID
    vi.spyOn(wicketPushService, 'getPublicKeyInfo').mockReturnValue({
      enabled: true,
      publicKey: DUMMY_VAPID.publicKey,
    });

    const device1 = makeSub('dev1');
    const device2 = makeSub('dev2', 'updates.push.services.mozilla.com');

    // Subscribe device 1 twice -> strictly 1 DB record (duplicate prevention)
    const s1 = await request(app)
      .post('/api/push/subscriptions')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ matchId: 'demo', subscription: device1 });
    const s1Dup = await request(app)
      .post('/api/push/subscriptions')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ matchId: 'demo', subscription: device1 });
    expect(s1.status).toBe(201);
    expect(s1Dup.status).toBe(201);
    expect(await PushSubscription.countDocuments({ userId: fanA._id })).toBe(1);

    // Subscribe device 2 for same user -> 2 records (multi-device)
    const s2 = await request(app)
      .post('/api/push/subscriptions')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ matchId: 'demo', subscription: device2 });
    expect(s2.status).toBe(201);
    expect(await PushSubscription.countDocuments({ userId: fanA._id })).toBe(2);

    // Unknown match -> 404
    const badMatch = await request(app)
      .post('/api/push/subscriptions')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ matchId: 'unknown-match', subscription: device1 });
    expect(badMatch.status).toBe(404);

    // Status exposes boolean only (never endpoint or keys)
    const statusRes = await request(app)
      .get('/api/push/status?matchId=demo')
      .set('Authorization', `Bearer ${tokenA}`);
    expect(statusRes.status).toBe(200);
    expect(statusRes.body).toEqual({ configured: true, subscribed: true, matchId: 'demo' });
    expect(JSON.stringify(statusRes.body)).not.toContain('fcm.googleapis.com');

    // Cross-user isolation: Fan B cannot unsubscribe Fan A's endpoint
    const crossUnsub = await request(app)
      .delete('/api/push/subscriptions')
      .set('Authorization', `Bearer ${tokenB}`)
      .send({ matchId: 'demo', endpoint: device1.endpoint });
    expect(crossUnsub.status).toBe(200);
    expect(crossUnsub.body.removed).toBe(false);
    expect(await PushSubscription.countDocuments({ userId: fanA._id })).toBe(2);

    // Fan A unsubscribes device 1 cleanly
    const ownUnsub = await request(app)
      .delete('/api/push/subscriptions')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ matchId: 'demo', endpoint: device1.endpoint });
    expect(ownUnsub.status).toBe(200);
    expect(ownUnsub.body.removed).toBe(true);
    expect(await PushSubscription.countDocuments({ userId: fanA._id })).toBe(1);
  });
});

describe('Task 27 — Wicket Push Dispatcher & Service Worker Handlers', () => {
  it('sends authoritative payload on wickets only, deduplicates events & endpoints, cleans 404/410, and isolates errors', async () => {
    const sentCalls = [];
    const mockWebPush = {
      setVapidDetails: vi.fn(),
      sendNotification: vi.fn(async (sub, payload, opts) => {
        if (sub.endpoint.includes('gone-410')) {
          const err = new Error('Gone');
          err.statusCode = 410;
          throw err;
        }
        if (sub.endpoint.includes('missing-404')) {
          const err = new Error('Not found');
          err.statusCode = 404;
          throw err;
        }
        if (sub.endpoint.includes('fail-500')) {
          const err = new Error('Provider down');
          err.statusCode = 500;
          throw err;
        }
        sentCalls.push({ endpoint: sub.endpoint, payload: JSON.parse(payload), opts });
      }),
    };

    const service = new WicketPushService({
      webPushClient: mockWebPush,
      vapidOverride: DUMMY_VAPID,
      concurrency: 2,
      ttlSeconds: 60,
    });

    const activeSub = makeSub('active');
    const goneSub = makeSub('gone-410');
    const missingSub = makeSub('missing-404');
    const failSub = makeSub('fail-500');

    await PushSubscription.create([
      { userId: fanA._id, matchId: DEMO_MATCH_ID, ...activeSub },
      // Same endpoint stored under Fan B (shared browser edge case) -> must push ONCE per batch
      { userId: fanB._id, matchId: DEMO_MATCH_ID, ...activeSub },
      { userId: fanA._id, matchId: DEMO_MATCH_ID, ...goneSub },
      { userId: fanA._id, matchId: DEMO_MATCH_ID, ...missingSub },
      { userId: fanB._id, matchId: DEMO_MATCH_ID, ...failSub },
    ]);

    // Non-wicket delivery -> ZERO notifications
    const dot = await persistDelivery(DEMO_MATCH_ID, { type: 'dot' });
    const nonWicketRes = await service.dispatchNow(dot);
    expect(nonWicketRes.skipped).toBe(true);
    expect(nonWicketRes.reason).toBe('not_wicket');
    expect(mockWebPush.sendNotification).not.toHaveBeenCalled();

    // Committed wicket delivery -> sends authoritative payload once per unique endpoint
    const wicket = await persistDelivery(DEMO_MATCH_ID, {
      type: 'wicket',
      dismissalType: 'bowled',
    });
    const expectedPayload = buildWicketNotificationPayload(wicket);
    expect(expectedPayload.title).toMatch(/^WICKET! /);
    expect(expectedPayload.body).toMatch(/is out!/);
    expect(expectedPayload.body).toContain(`${wicket.ball.scoreAfter}/${wicket.ball.wicketsAfter}`);
    expect(expectedPayload.body).toContain(`(${wicket.ball.oversAfter} overs)`);
    expect(expectedPayload.icon).toBe('/icons/icon-192.png');

    const wicketRes = await service.dispatchNow(wicket);
    expect(wicketRes.sent).toBe(1);
    expect(wicketRes.failed).toBe(1);
    expect(wicketRes.cleaned).toBe(2);
    expect(sentCalls).toHaveLength(1);
    expect(sentCalls[0].opts).toEqual({ TTL: 60, urgency: 'high' });
    expect(sentCalls[0].payload.tag).toBe(`wicket-demo-1-${wicket.ball.seq}`);

    // Expired 404/410 records deleted; active & transient-500 remain
    expect(await PushSubscription.countDocuments({ endpoint: goneSub.endpoint })).toBe(0);
    expect(await PushSubscription.countDocuments({ endpoint: missingSub.endpoint })).toBe(0);
    expect(await PushSubscription.countDocuments({ endpoint: failSub.endpoint })).toBe(1);

    // Duplicate/replay processing of same wicket -> ZERO additional notifications
    const dupRes = await service.dispatchNow(wicket);
    expect(dupRes.skipped).toBe(true);
    expect(dupRes.reason).toBe('duplicate_event');
    expect(sentCalls).toHaveLength(1);
  });

  it('registers push and notificationclick handlers in client/sw.js safely', () => {
    const sw = fs.readFileSync(clientSwPath, 'utf8');
    expect(sw).toContain("addEventListener('push'");
    expect(sw).toContain('showNotification');
    expect(sw).toContain("addEventListener('notificationclick'");
    expect(sw).toContain('client.focus()');
    expect(sw).toContain('clients.openWindow');
    expect(sw).toContain("url.pathname.startsWith('/api/')");
  });
});

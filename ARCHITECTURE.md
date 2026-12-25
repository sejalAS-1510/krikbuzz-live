# Architecture — Krikbuzz Live

Concise technical overview of the **implemented** Krikbuzz Live architecture for India AI Open Round 2.

---

## 1. System Architecture

```mermaid
flowchart TD
    Clients["Web & Mobile Browsers (React 19 + Vite + Tailwind v4)"]

    subgraph Edge["Single Origin / DeployInn Reverse Proxy"]
        HTTP["REST API (/api/*) & Static SPA (client/dist)"]
        WS["Native WebSocket Gateway (/ws via ws)"]
    end

    subgraph Server["Node.js 24 + Express + http.createServer"]
        Auth["Auth & RBAC (bcrypt + HS256 JWT)"]
        MatchAPI["Match, Replay, Prediction, Chat, Ask & Push Controllers"]
        Sim["MatchSimulator (drift-aware, 2500ms)"]
        Engine["Pure Cricket Scoring Engine (T5)"]
        WSHub["Room Fan-out, Replay Handoff & Heartbeat"]
        Settle["Async Prediction Settlement & Leaderboard"]
        CommWorker["Async CommentaryWorker & Cache (v7)"]
        SummaryWorker["Async InningsSummaryWorker (G2)"]
        PushWorker["Async WicketPushService (VAPID)"]
        ModService["Chat Moderation & Rolling 5/10s Limiter"]
        AskService["Ask the Match Intent Parser + DB Answers"]
    end

    subgraph Data["Persistence & External Services"]
        Mongo["MongoDB Atlas Replica Set (krikbuzz_live)"]
        CF["Cloudflare Workers AI (granite-4.0-h-micro)"]
    end

    Clients -->|"HTTPS REST"| HTTP
    Clients <-->|"WSS /ws?matchId=demo&since=seq"| WS
    HTTP --> Auth
    HTTP --> MatchAPI
    WS <--> WSHub
    Sim --> Engine
    Sim -->|"transactional persistDelivery()"| Mongo
    Sim -->|"post-commit ball"| WSHub
    Sim -->|"fire-and-forget"| CommWorker
    Sim -->|"post-broadcast"| Settle
    Sim -->|"post-broadcast (innings end)"| SummaryWorker
    Sim -->|"post-broadcast (wicket)"| PushWorker
    MatchAPI --> Mongo
    MatchAPI --> ModService
    MatchAPI --> AskService
    ModService --> CF
    AskService --> CF
    CommWorker --> CF
    CommWorker --> Mongo
    CommWorker -->|"commentary"| WSHub
    SummaryWorker --> CF
    SummaryWorker --> Mongo
    SummaryWorker -->|"innings_summary"| WSHub
    Settle --> Mongo
    Settle -->|"predictions_settled / leaderboard_update"| WSHub
    WSHub -->|"snapshot replay"| Mongo
```

A single Express process (`server/src/app.js` wrapped in `http.createServer` inside `server/src/server.js`) serves `/api/*`, `client/dist`, and `/ws` on the same port. Importing `app.js` never opens a port or starts background workers, keeping Supertest and `MongoMemoryReplSet` isolated.

---

## 2. Database Models & Indexes (`server/src/models/`)

MongoDB Atlas (`krikbuzz_live`, replica set required for multi-document transactions) stores **11 collections** with no TTL deletion on match history, predictions, or chat:

| Model | Purpose | Key Indexes | Retention |
| --- | --- | --- | --- |
| `User` | Accounts (`name`, lowercase `email`, `password` with `select: false`, `role`: `'fan' \| 'admin'`) | `{ email: 1 }` unique | Per registered user |
| `Match` | Authoritative match snapshot (`matchId`, `cycleId`, `lastSeq`, `predictionGuard`, bounded `state`) | `{ matchId: 1 }` unique | 1 doc per match |
| `Ball` | Hot delivery records with monotonic `seq` and optional `commentary` | `{ matchId: 1, seq: 1 }` unique; `{ matchId: 1, cycleId: 1, inningsNumber: 1, overNumber: 1, seq: 1 }` | Bounded to **2 cycles** (current + previous) |
| `BallArchive` | Lossless gzip-compressed (`gzip-json-v1`) completed cycles | `{ matchId: 1, cycleId: 1 }` unique; `{ matchId: 1, lastSeq: 1 }` unique; `{ matchId: 1, firstSeq: 1 }` unique | 1 doc per archived cycle |
| `SimulatorLease` | Distributed simulator lock with `expiresAt` and monotonic `fencingToken` | `{ leaseKey: 1 }` unique | 1 doc (`simulator:demo`) |
| `Prediction` | Over-run picks (`"0-5"`, `"6-10"`, `"11+"`), status, `points` | `{ matchId: 1, cycleId: 1, innings: 1, over: 1, userId: 1 }` unique; `{ matchId: 1, cycleId: 1, innings: 1, over: 1, status: 1 }`; `{ matchId: 1, status: 1, userId: 1, points: 1 }` | Persistent |
| `ChatMessage` | Immutable fan chat (`text` max 300 chars, server `createdAt`) | `{ matchId: 1, createdAt: -1, _id: -1 }` | Persistent |
| `CommentaryCache` | Validated LLM sentence templates per base key & version (`v7`) | `{ signature: 1, version: 1 }` unique; `{ version: 1, nextAttemptAt: 1 }` | Bounded (`11` base keys) |
| `CommentaryJob` | Pending/retry queue for non-blocking AI commentary restart recovery | `{ matchId: 1, seq: 1 }` unique; `{ status: 1, nextAttemptAt: 1, seq: 1 }` | Deleted on completion |
| `InningsSummary` | Persisted AI innings summary + exact 3 server-rendered highlights | `{ matchId: 1, cycleId: 1, inningsNumber: 1 }` unique | 1 doc per completed innings |
| `PushSubscription` | User-scoped Web Push subscriptions (HTTPS allowlisted endpoints) | `{ userId: 1, matchId: 1, endpoint: 1 }` unique; `{ matchId: 1, userId: 1 }`; `{ endpoint: 1 }` | Cleaned up on unsubscribe / `404` / `410` |

---

## 3. Simulator, Scoring & Persistence Flow

- **Pure Scoring Engine (`server/src/services/cricket/`):** Decoupled from HTTP/DB/timers/AI. Implements T5 (`demo`, 5 overs × 6 legal balls, 2 innings, `MUM` vs `DEL`, 5-bowler rotation). `applyDelivery()` uses `structuredClone`, tracks overs strictly via integer `legalBalls`, handles wides/no-balls/free hits/wickets/strike rotation, and bounds `state` to `currentOverDeliveries` + `lastCompletedOver`.
- **MatchSimulator (`matchSimulator.js`):** Read-first `getCurrentMatch()` lookup (falls back to `getOrCreateDemoMatch()` only when absent) at `SIMULATOR_INTERVAL_MS` (`2500ms` default), fenced by `SimulatorLease`. Automatically calls `startNextCycle()` after match completion while keeping `seq` monotonic forever.
- **Transactional Persistence (`matchPersistence.js`):** `persistDelivery()` runs inside a MongoDB transaction (`majority` read/write concern) verifying the lease fencing token, applying the scoring engine, incrementing `lastSeq`, updating `Match` with optimistic `{ _id, cycleId, lastSeq }`, and inserting the compact `Ball` document. All WebSocket, AI, prediction settlement, and push side effects happen strictly **after commit**.
- **Hot + Archived Replay (`ballArchive.js`):** Keeps the current and previous cycles hot; older completed cycles are verified, gzip-compressed (`gzip-json-v1`), round-trip checked, inserted into `BallArchive`, and deleted from `Ball` atomically outside the cycle transition transaction. `iterateBallsSince()` uses a hot-first contiguous prefix fast path inside a snapshot transaction and falls back to `BallArchive` only when archived history is needed.

---

## 4. WebSocket Broadcasting, Replay & Gap Recovery

Endpoint: `/ws?matchId=<id>&since=<seq>` (native `ws`, same HTTP port, public viewing, `since` defaults to `0`).

- **Payload modes (`server/src/websocket/messages.js`):** Every ball frame carries top-level `type: "ball"` and monotonic integer `seq`.
  - **`partial` (ordinary live deliveries):** Omits static `teams`, `config`, `completedInnings`, and untouched players via `compactCurrentInnings()`.
  - **`transition` (innings end, match completion, `cycle_started`):** Omits static `teams`/`config`, untouched players, and duplicate `completedInnings` entries. End of innings 1 sends compacted `completedInningsDelta` (`currentOverDeliveries: []`); match completion sends final innings once in `currentInnings` (preserving Final Over deliveries); innings 2 ball 1 uses `partial`.
  - **Stateless replay (`matchDoc === null`):** Omits `stateScope`, `matchState`, and `currentInnings` so historical frames never overwrite the live scoreboard.
- **Race-free handoff (`wsServer.js`):** Registers each socket in `'replaying'` mode before reading `Match.lastSeq`, streams missed deliveries from `iterateBallsSince()`, buffers arriving live balls (`pendingBuffer`, max `500`), drains/deduplicates overlapping `seq` values, backfills any gaps from MongoDB, and switches synchronously to `'live'`.
- **Fan-out & hygiene:** Single JSON serialization per broadcast, zero-copy `Set` iteration, zero per-client DB queries, `25s` ping/pong heartbeats, and slow-client closure (`1013`) when `bufferedAmount > 1 MB`. Non-ball events (`cycle_started`, `predictions_settled`, `leaderboard_update`, `chat_message`, `commentary`, `innings_summary`) never mutate `ball.seq`.
- **Client merging (`useLiveMatch.js`):** Merges `partial` and `transition` updates safely with `cycleId`/`innings` checks and refreshes `GET /api/matches/:id` automatically whenever static base state or prior completed innings are missing.

---

## 5. Predictions, Settlement & Leaderboard

- **Validation & locking (`predictionService.js`):** Accepts `{ innings, over, bucket }` (`"0-5"`, `"6-10"`, `"11+"`), derives `userId` from JWT and `cycleId` from MongoDB, and checks `currentOverDeliveries.length > 0` (locks on the first delivery including wides/no-balls). `{ innings: 2, over: 1 }` opens once the final over of innings 1 starts.
- **Concurrency safety:** `submitPrediction()` increments `Match.predictionGuard` filtered by `{ _id, cycleId, lastSeq, status: 'in_progress' }` inside the same transaction as `Prediction.create()`, forcing a real write-write conflict against simultaneous deliveries or cycle rollovers.
- **Idempotent settlement & leaderboard:** Runs post-broadcast via at most 3 bucket-scoped `updateMany` queries filtered by `status: 'pending'` (exact `10`, adjacent `3`, miss `0`; partial overs settle on actual runs; never-started overs become `void`). `recoverPendingPredictions()` runs on startup. `GET /api/matches/:id/leaderboard` aggregates settled points across cycles (deterministic tie-break: `totalPoints desc → correctCount desc → predictionCount asc → name asc → userId asc`), broadcasting `predictions_settled` and a single per-batch `leaderboard_update` with monotonic version guard.

---

## 6. Chat Moderation & Rate Limiting

Pipeline on `POST /api/matches/:id/chat`:
1. **Auth (`401`)** — Bearer JWT verified from MongoDB.
2. **Validation (`400`)** — trimmed non-empty string, max `300` chars; ignores client-supplied identity/timestamp.
3. **Match check (`404`)** — confirms target match exists before consuming quota.
4. **Rate limiter (`429` + `Retry-After`)** — synchronous in-memory `SlidingWindowRateLimiter` (`5` msgs / `10s` per user, bounded `10,000`-key LRU), enforced *before* AI calls.
5. **AI moderation (`422` / `503`)** — wraps untrusted text in `<untrusted_message>` delimiters, evaluates English/Hindi/Hinglish via Cloudflare Workers AI (`max_tokens: 32`, `temperature: 0`, `8s` timeout), and accepts only strict `ALLOW`/`BLOCK`. Abuse returns `422` (never stored/broadcast); errors fail closed with `503`.
6. **Persist (`201`) & broadcast** — stores `ChatMessage` and emits `chat_message` once to the match room.

---

## 7. AI Commentary, Grounded Q&A & Innings Summaries

Shared native-`fetch` client (`server/src/services/ai/cloudflareClient.js`) targeting `@cf/ibm-granite/granite-4.0-h-micro` with strict `AbortController` timeouts and sanitized errors.

- **Commentary (`commentaryService.js`, `commentaryCache.js`, `commentaryWorker.js`):** Caches validated LLM sentence templates under **11 reusable base keys** (`COMMENTARY_CACHE_VERSION = 'v7'`) covering all **28** T5 signatures, substituting authoritative player names/runs/extras/dismissals deterministically (with narrow grammatical normalizations for `runs_4` and `wicket_caught`, plus deterministic free-hit context). Runs fire-and-forget post-commit with `CommentaryJob` restart recovery, bounded concurrency (`2`), `20s` timeout, exponential backoff, and `5m` deferred recovery. Fallback text is never saved or labeled as AI.
- **Ask the Match (`askMatchService.js`):** Classifies natural-language questions inside `<untrusted_question>` delimiters into 15 allowlisted intents + `unsupported` (`temperature: 0`, `10s` timeout), computing **100%** of numbers/names deterministically from `Match` + latest `12` current-cycle `Ball` records. **Task 29 grounding fixes (commit `5197748`):**
  - Pre-classification guard refuses temporal/out-of-scope/speculative queries (`yesterday`, `tomorrow`, `last night`, `last/previous/upcoming match/season/...`, `next over/ball/delivery`, `will ... score/hit/take/be/win/lose`) before calling Cloudflare.
  - Explicit delivery-count requests (`last/previous/past/most recent N balls/deliveries`) parse `deliveryCount`, bypass AI classification for plain listings, and return unavailable when out of window bounds (`< 1` or `> recentBalls.length`).
  - LLM `unsupported` rescue is restricted strictly to `chase_status`.
- **Innings Summary — G2 (`inningsSummaryService.js`):** Deterministically extracts candidate facts from completed innings + persisted `Ball` records and prompts Cloudflare for JSON `{ summary, highlightIds }`. **Task 29 grounding fix (commit `5197748`):** `summaryOptions(facts)` defines two exact server-approved summary claims; `validateInningsSummaryOutput()` accepts only an exact normalized match (rejecting ungrounded claims such as attributing a team total to the leading batter with `ungrounded_claim`), and all 3 highlights are rendered strictly from authoritative server facts. Stored in `InningsSummary`, emitted via `innings_summary`, and retains `previousMatchSummary` across demo cycle rollovers.

---

## 8. Bonus Feature Architecture

- **Offline Scorecard PWA:** `client/public/manifest.webmanifest` + PNG icons + build-time SHA-256 `client/dist/sw.js` (production-only registration, network-first navigation with `/index.html` fallback, cache-first static assets, strict bypass for `/api/*`, `/ws`, non-`GET`, cross-origin, and `Authorization`). `offlineScorecard.js` stores one bounded, strictly allowlisted public-only record per `matchId` in IndexedDB with monotonic `(cycleId, lastSeq)` writes; returning online triggers an authoritative REST resync.
- **Voice Ask the Match:** `voiceSpeech.js` + `useVoiceAsk.js` + `AskMatch.jsx` wrap browser-native `SpeechRecognition`/`webkitSpeechRecognition` (`en-IN`) and `speechSynthesis`. Sends only finalized transcript text to `POST /api/matches/:id/ask` (no raw audio stored/sent; browser recognition may use vendor cloud services), guards against duplicate `isFinal` dispatches, speaks replies only for voice-initiated queries using cricket-aware pronunciation, and cleans up on unmount/offline/tab-hide.
- **Web Push Notifications for Wickets:** `web-push` (VAPID, optional `VAPID_*` env vars) + `PushSubscription` + SSRF-safe HTTPS allowlist (`pushValidation.js`) + `/api/push/*` (`Cache-Control: no-store`, user-isolated) + `WicketPushService` (triggered strictly post-broadcast on `ball.isWicket`, concurrency `5`, TTL `60s`, FIFO event dedup, `404`/`410` auto-cleanup). `client/sw.js` handles `push` and `notificationclick`; `usePushNotifications.js` cleans up on logout.

---

## 9. Design Decisions, Trade-offs & Scaling Limitations

| Decision | Benefit | Trade-off |
| --- | --- | --- |
| Single repo + single origin | Simple Docker build, zero prod CORS friction | Tighter deploy coupling |
| Native `ws` over Socket.IO | Low framing overhead, exact `/ws` contract | Manual heartbeat, replay, and backoff |
| `partial`/`transition` payloads + stateless replay | Smaller broadcasts without fragile JSON patches | One REST fetch if base state/prior innings missing |
| Gzip `BallArchive` (2 hot cycles) | Lossless history inside Atlas M0 without TTL deletion | Archived reads/updates require gunzip/re-gzip |
| Cached AI templates (`v7`) + exact summary claims | Reuses real LLM wording with minimal ongoing token usage | Less phrasing spontaneity than uncached generation |

**Scaling limitations (what breaks first on the current single-instance host):**
1. **Egress & sockets:** Pushing multi-KB balls every `2.5s` to massive fan counts saturates a single process's egress bandwidth and file descriptors.
2. **In-memory state (G1 unimplemented):** WebSocket rooms (`wsServer.js`) and the rolling `5/10s` chat rate limiter (`chatRateLimiter.js`) reside in process memory; horizontal scaling requires **Redis Pub/Sub** (behind `broadcastToMatch()`) and a shared Redis rate-limiter script — **neither is implemented**.
3. **Database & AI quotas:** Atlas M0 connections/IOPS and Cloudflare Workers AI daily quotas bound concurrent reconnect storms and chat/Ask throughput.

---

## 10. Latest Production WebSocket Benchmark

Read-only verification against **`https://krikbuzz-live-2.deployinn.com`** using `server/src/scripts/verifyProductionWebSocket.js` (`50` simultaneous WSS clients, `10`-client disconnect/reconnect replay):

| Metric | Latest Production Result |
| --- | --- |
| Connected clients | `50 / 50` |
| Steady-state live frames | `3,500 / 3,500` |
| Missing / Duplicate / Out-of-order | `0 / 0 / 0` |
| Reconnect recovery | `10 / 10` (`50 / 50` missed frames replayed in order) |
| Fan-out spread (avg / median / P95 / max) | `311.16 ms` / `143.10 ms` / `1,204.26 ms` / `2,859.16 ms` |
| Deliveries exceeding `1,000 ms` spread | `6 / 70` steady-state · `1 / 3` post-reconnect |

> **Latency caveat:** These figures measure **first-to-last client receipt spread** from a single remote vantage point (not server-to-client one-way latency, as cross-clock deltas are unreliable). Because `6/70` steady-state and `1/3` post-reconnect deliveries exceeded `1` second over the public internet / single-node host, **guaranteed sub-second delivery for every packet is not claimed.**

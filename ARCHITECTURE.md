# Architecture — Krikbuzz Live

Engineering documentation describing how Krikbuzz Live is structured, why key choices were made, and what its current limits are.

## System Overview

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

One Express server wrapped in `http.createServer` handles `/api/*`, the built React app (`client/dist`), and the native `ws` gateway on `/ws` over the same port. Same-origin hosting keeps deployment simple and avoids production CORS setup. App setup is separated from port binding and background workers so automated tests can import routes cleanly against an isolated in-memory replica set.

## Database Models & Indexes

MongoDB Atlas (`krikbuzz_live`, replica set required for transactions) holds 11 collections with no TTL deletion on match history, predictions, or chat:

| Model | Purpose | Key Indexes | Retention |
| --- | --- | --- | --- |
| `User` | Accounts (`name`, lowercase `email`, hidden `password`, `role`: `fan` / `admin`) | `{ email: 1 }` unique | Per registered user |
| `Match` | Current match snapshot (`matchId`, `cycleId`, `lastSeq`, `predictionGuard`, bounded `state`) | `{ matchId: 1 }` unique | 1 doc per match |
| `Ball` | Hot deliveries with monotonic `seq` and optional `commentary` | `{ matchId: 1, seq: 1 }` unique; `{ matchId: 1, cycleId: 1, inningsNumber: 1, overNumber: 1, seq: 1 }` | 2 cycles (current + previous) |
| `BallArchive` | Lossless gzip (`gzip-json-v1`) completed cycles | `{ matchId: 1, cycleId: 1 }` unique; `{ matchId: 1, lastSeq: 1 }` unique; `{ matchId: 1, firstSeq: 1 }` unique | 1 doc per archived cycle |
| `SimulatorLease` | Ownership lock with `expiresAt` and monotonic `fencingToken` | `{ leaseKey: 1 }` unique | 1 doc per simulated match |
| `Prediction` | Over-run picks (`0-5`, `6-10`, `11+`), status, `points` | `{ matchId: 1, cycleId: 1, innings: 1, over: 1, userId: 1 }` unique; `{ matchId: 1, cycleId: 1, innings: 1, over: 1, status: 1 }`; `{ matchId: 1, status: 1, userId: 1, points: 1 }` | Persistent |
| `ChatMessage` | Fan messages (max 300 chars, server `createdAt`) | `{ matchId: 1, createdAt: -1, _id: -1 }` | Persistent |
| `CommentaryCache` | Validated LLM sentence templates (`v7`) | `{ signature: 1, version: 1 }` unique; `{ version: 1, nextAttemptAt: 1 }` | 11 base keys |
| `CommentaryJob` | Pending/retry queue for commentary recovery | `{ matchId: 1, seq: 1 }` unique; `{ status: 1, nextAttemptAt: 1, seq: 1 }` | Deleted on completion |
| `InningsSummary` | AI innings summary and 3 server-rendered highlights | `{ matchId: 1, cycleId: 1, inningsNumber: 1 }` unique | 1 doc per completed innings |
| `PushSubscription` | User-scoped HTTPS Web Push subscriptions | `{ userId: 1, matchId: 1, endpoint: 1 }` unique; `{ matchId: 1, userId: 1 }`; `{ endpoint: 1 }` | Removed on unsubscribe / `404` / `410` |

## Scoring Engine, Simulator & Persistence

The cricket scoring engine is a pure module with no database, timer, or network dependencies. It models the T5 demo format (5 overs per innings, 6 legal balls per over, 2 innings), computes overs from integer legal balls only, and keeps `Match.state` bounded to the active over and last completed over. Because scoring is isolated from side effects, both the simulator and unit tests exercise the exact same rules.

The simulator reads the existing match before falling back to creation, runs on a configurable interval (2500ms default), and holds a MongoDB lease with a fencing token so stale instances cannot write deliveries. Each delivery commits inside a multi-document transaction that checks the lease, updates `Match` with an optimistic `{ _id, cycleId, lastSeq }` guard, increments `lastSeq` monotonically across innings and cycles, and inserts a `Ball` record. WebSocket broadcasts, AI jobs, prediction settlement, and push notifications only fire after the transaction commits.

Only the current and previous cycles stay hot in `Ball`. Older completed cycles are verified for sequence continuity, compressed with gzip, checked for lossless round-tripping, written to `BallArchive`, and removed from `Ball` atomically outside the cycle rollover transaction. Replay reads check hot storage first inside a snapshot transaction and touch `BallArchive` only when older deliveries are requested.

## WebSocket Fan-out & Ordered Replay

Clients connect publicly to `/ws?matchId=<id>&since=<seq>` (default `since=0`) using the native `ws` library on the main HTTP server. Choosing native `ws` avoids Socket.IO framing overhead and keeps sequence replay explicit.

Live ball messages carry `type: "ball"` and a monotonic `seq` using three payload shapes:
- `partial` for ordinary live deliveries, omitting static `teams`, `config`, `completedInnings`, and untouched players.
- `transition` for innings breaks, match completion, and `cycle_started`, omitting static config/teams and duplicated innings objects.
- Stateless replay frames with no `stateScope` or live state snapshot, so history never overwrites the current scoreboard.

To avoid missing balls between replay and live delivery, each socket joins its room in `replaying` mode before the server reads `Match.lastSeq`. Missed balls stream from hot and archived storage while arriving live frames buffer per socket, then the server drains overlapping sequences, backfills any gaps from MongoDB, and switches the socket to `live`. Each live message is serialized once per broadcast with zero per-client database queries. Dead sockets are dropped via 25s ping/pong heartbeats, and slow sockets exceeding 1 MB buffered are closed with code `1013`. Non-ball events (`cycle_started`, `predictions_settled`, `leaderboard_update`, `chat_message`, `commentary`, `innings_summary`) share the room without altering ball sequence numbers. The client merges `partial` and `transition` updates safely and refreshes `GET /api/matches/:id` if static base state or a prior completed innings is missing.

## Predictions, Leaderboard & Chat

Predictions require a verified JWT and accept `{ innings, over, bucket }` (`0-5`, `6-10`, `11+`), deriving user identity and `cycleId` on the server. An over locks on its first delivery, including wides and no-balls, based on `currentOverDeliveries.length > 0`. To prevent race conditions against simultaneous deliveries or cycle rollovers, submitting a prediction increments `Match.predictionGuard` inside the same transaction as inserting the prediction. Settlement runs after broadcasts using up to three idempotent bucket `updateMany` calls (`10` exact, `3` adjacent, `0` miss; never-started overs are marked `void`). Pending predictions recover on startup. The public leaderboard aggregates settled scores across cycles with deterministic tie-breaking (points descending, exact hits descending, attempts ascending, name ascending, user ID ascending) and broadcasts one `leaderboard_update` per settlement batch.

Chat submissions (`POST /api/matches/:id/chat`) run in fixed order: JWT authentication (`401`), validation up to 300 trimmed characters (`400`), match existence (`404`), an in-memory rolling 5-per-10s rate limiter returning `429` with `Retry-After`, and AI moderation before persistence (`201`) and room broadcast. Rate limiting runs before moderation so burst traffic does not burn AI quota. Moderation wraps user text in delimiters, evaluates English, Hindi, and Hinglish through Cloudflare Workers AI, returns `422` for blocked text without storing or broadcasting it, and fails closed with `503` on provider errors.

## AI Services

All AI features share a native-`fetch` Cloudflare Workers AI client targeting `@cf/ibm-granite/granite-4.0-h-micro` with explicit timeouts and sanitized errors. The model is never trusted to invent scores or player statistics.

- Commentary: Runs asynchronously after ball commits using a versioned template cache (`v7`) with 11 base keys covering the 28 reachable T5 delivery signatures. Validated sentence templates fill in authoritative player names, runs, extras, dismissals, and free-hit text deterministically. Failed jobs persist in `CommentaryJob` for bounded retry and restart recovery, and deterministic fallback lines are never stored or labeled as AI.
- Ask the Match: Public `POST /api/matches/:id/ask` returns `{ "answer": "..." }` using 22 allowed intents (21 supported intents plus `unsupported`). A pre-classification guard rejects speculative, temporal, off-topic, and prompt-injection questions before calling the model. Unambiguous explicit target (`chase_status`), factual extras (`extras`), and recent delivery (`recent_deliveries`, preserving explicit numeric counts and bounds) questions resolve deterministically before calling the model, while other phrasing goes to the LLM for intent and entity extraction. If the LLM returns `unsupported`, only unambiguous `chase_status` questions are rescued. All answers are computed deterministically from `Match.state` and the latest 12 current-cycle `Ball` rows; for `last_wicket`, if no matching wicket appears in those 12 balls, the controller runs one targeted, cycle-isolated `Ball.findOne` query sorted by descending `seq`.
- Innings summaries: When an innings completes, the server extracts candidate facts from stored state and `Ball` rows and asks the model to choose 3 distinct highlight IDs plus one summary option from a server-approved list. Outputs that fail exact claim matching or highlight validation are rejected so totals cannot be misattributed to individual players. Highlights are always rendered directly from authoritative server facts, saved once per innings in `InningsSummary`, broadcast over WebSocket, and retain the previous cycle's second-innings summary across demo rollovers.

## Bonus Features

- Offline Scorecard PWA: A build-time Vite step generates `sw.js` with a content-hashed app-shell cache registered only in production. Navigations use network-first with cached `/index.html` fallback; static assets use cache-first; `/api/*`, `/ws`, non-`GET`, cross-origin, and authenticated requests bypass the worker. Public-only scorecard snapshots persist in IndexedDB (one record per match, monotonic `(cycleId, lastSeq)` writes) with an automatic REST resync when returning online.
- Voice Ask the Match: Uses browser-native `SpeechRecognition` / `webkitSpeechRecognition` (`en-IN`) and `speechSynthesis`. Only finalized transcript text reaches `/api/matches/:id/ask` (no raw audio is stored or uploaded by the app, though browser speech recognition may use vendor cloud services). Replies are read aloud only for voice-submitted questions with cricket-aware phrasing.
- Web Push for wickets: Uses `web-push` with optional VAPID keys so missing keys never break startup. Subscription endpoints are restricted to an HTTPS allowlist, `/api/push/*` routes disable caching and isolate users, and wicket dispatches run after ball broadcast with bounded concurrency, short TTL, deduplication, and automatic cleanup on `404`/`410`.

## Key Trade-offs & Scaling Limits

| Decision | Benefit | Trade-off |
| --- | --- | --- |
| Single repo and single origin | Simple Docker build and no production CORS friction | Tighter deploy coupling |
| Native `ws` over Socket.IO | Lower overhead and explicit `/ws` contract | Manual heartbeat, replay, and reconnect logic |
| `partial` / `transition` payloads | Smaller live messages without fragile JSON patching | Requires one REST fetch if base state is missing |
| Gzip `BallArchive` (2 hot cycles) | Lossless history inside Atlas M0 without TTL deletion | Archived reads require decompression |
| Cached templates & exact summary claims | Reuses real LLM wording with lower ongoing token usage | Less phrasing variety than per-ball generation |

Current single-instance limits:
- High fan counts saturate one process's egress bandwidth and socket limits when pushing live updates every 2.5 seconds.
- Multi-instance WebSocket scaling (G1) is unimplemented: room sets and the 5-per-10s chat rate limiter live in process memory. Horizontal scaling would require Redis Pub/Sub behind room broadcasts and a shared Redis rate limiter.
- Atlas M0 connections, IOPS, and Cloudflare Workers AI daily quotas limit heavy reconnect storms and chat/Ask concurrency.

## Latest Production WebSocket Benchmark

Read-only verification against `https://krikbuzz-live-2.deployinn.com` using `server/src/scripts/verifyProductionWebSocket.js` (50 simultaneous WSS clients, 10-client disconnect/reconnect replay):

| Metric | Result |
| --- | --- |
| Connected clients | 50 / 50 |
| Steady-state live frames | 3,500 / 3,500 |
| Missing / duplicate / out-of-order | 0 / 0 / 0 |
| Reconnect recovery | 10 / 10 (50 / 50 missed frames replayed in order) |
| Fan-out spread (avg / median / P95 / max) | 311.16 ms / 143.10 ms / 1,204.26 ms / 2,859.16 ms |
| Deliveries exceeding 1,000 ms spread | 6 / 70 steady-state · 1 / 3 post-reconnect |

These timings measure first-to-last client receipt spread from a single remote machine rather than one-way server latency, since server and client clocks are not synchronized. Because occasional deliveries exceeded 1 second over the public internet and single-node host, guaranteed sub-second delivery for every packet is not claimed.

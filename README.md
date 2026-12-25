# Krikbuzz Live

Mobile-first real-time cricket match centre with an always-live T5 demo simulator, native WebSocket replay, over-run predictions, moderated fan chat, and grounded AI commentary and Q&A.
**Live:** https://krikbuzz-live-2.deployinn.com · **Architecture:** [ARCHITECTURE.md](ARCHITECTURE.md)

## Feature Status

| Req | Feature | Status |
| --- | --- | --- |
| **M1** | Auth & RBAC (`signup`, `login`, `me`, HS256 JWT, `bcrypt`, `fan`/`admin`, admin CLI) | Implemented |
| **M2** | Always-live `demo` T5 simulator (`2.5s`), monotonic `seq`, MongoDB + gzip `BallArchive` | Implemented |
| **M3** | Native `/ws?matchId=<id>&since=<seq>`, `partial`/`transition` payloads, ordered replay | Implemented (see limitations) |
| **M4** | Predictions (`0-5`, `6-10`, `11+`), first-ball locking, auto-settlement, leaderboard | Implemented |
| **M5** | Persistent chat, `5/10s` rolling limiter (`429`), AI moderation (`422`/`503`), WS sync | Implemented |
| **M6(a)** | Non-blocking AI commentary via versioned template cache (`v7`), WS patch | Implemented |
| **M6(b)** | Grounded **Ask the Match** (scores, chase, players, overs, wickets, boundaries, deterministic DB answers) | Implemented |
| **M7** | Responsive UI (`320px`–`1440px`), loading/empty/error states, keyboard & ARIA basics | Implemented |
| **G1** | Multi-instance WebSocket scaling with Redis Pub/Sub | Unimplemented |
| **G2** | Non-blocking AI innings summary with 3 server-rendered highlights | Implemented |
| **Bonus** | Offline Scorecard PWA · Voice Ask (`en-IN` Web Speech) · Wicket Web Push (VAPID) | Implemented |

## Tech Stack

- **Frontend:** React 19, Vite 6, Tailwind CSS v4, React Router 7, Lucide React, local Inter font.
- **Backend & Data:** Node.js 24 (ESM), Express 4, native `ws`, `web-push`, MongoDB Atlas (Mongoose 9 replica set).
- **AI, Testing & Deploy:** Cloudflare Workers AI (`@cf/ibm-granite/granite-4.0-h-micro`), Vitest, Supertest, `MongoMemoryReplSet`, Docker.

## Local Setup

Requires Node.js (`^22.12.0 || ^24.0.0 || >=26.0.0`), npm workspaces, and a MongoDB replica set (Atlas M0+ or local; tests use `MongoMemoryReplSet`). Copy [server/.env.example](server/.env.example) to `server/.env` and fill in your values (never commit real secrets).

```bash
npm install
npm run dev       # Vite (:5173) + Express/WS (:5000)
npm run build     # Production build -> client/dist
npm start         # Production server serving API, WS & client/dist
```

## Evaluator Login

- Public views (scoreboard, commentary, scorecard, leaderboard, chat history, Ask the Match) require no sign-in.
- Register via `/signup` or `POST /api/auth/signup` for a `fan` account (public signup never grants `admin`).
- No default admin exists; provision one for `POST /api/matches/:id/simulate` via CLI:

  ```powershell
  $env:ADMIN_NAME="Evaluator"; $env:ADMIN_EMAIL="admin@example.com"; $env:ADMIN_PASSWORD="StrongPassword123!"; npm run create-admin
  ```

## Mandatory API & WebSocket Contract

| Endpoint | Auth | Notes |
| --- | --- | --- |
| `GET /api/health` | Public | `{"status":"ok"}` |
| `POST /api/auth/signup` · `login` · `GET me` | Public / JWT | `{token,user}` (`signup` enforces `role: "fan"`) |
| `GET /api/matches` · `GET /api/matches/:id` | Public | Match list and authoritative snapshot (`lastSeq`) |
| `GET /api/matches/:id/balls?since=<seq>` | Public | `{"balls":[...]}` (hot + archived, ascending `seq`) |
| `GET /api/matches/:id/summaries` | Public | Current cycle summaries + `previousMatchSummary` |
| `POST /api/matches/:id/simulate` | Admin JWT | Trigger next delivery (`401`/`403` otherwise) |
| `POST /api/matches/:id/predictions` · `GET .../me` | Bearer JWT | `{innings,over,bucket}`; `409` once locked/duplicate |
| `GET /api/matches/:id/leaderboard` | Public | Ranked cumulative points across demo cycles |
| `GET` / `POST /api/matches/:id/chat` | Public / JWT | Latest 50 msgs; `POST` enforces `429` (`5/10s`), `422`, `503` |
| `POST /api/matches/:id/ask` | Public | `{question}` → `{"answer":"..."}` |
| `GET`/`POST`/`DELETE /api/push/*` | Key public / JWT | VAPID public key & user-isolated subscriptions |
| `WS /ws?matchId=demo&since=<seq>` | Public | `type:"ball"` monotonic `seq`; `partial`/`transition`/stateless replay |

## Testing & Verification

```bash
npx --workspace=server vitest run --maxWorkers=2
npm run build
npm audit --omit=dev
```

**Latest verified results:** `192/192` tests passing across `24` files, clean production build, and `0` production audit vulnerabilities.

## Bonus Feature Testing

- **Offline Scorecard PWA:** Visit the production build once online, install it, switch DevTools to **Offline**, reload `/?tab=scorecard`, switch innings, then reconnect to verify catch-up.
- **Voice Ask the Match:** On HTTPS or `localhost` (Chrome/Edge/Safari), open **Ask AI**, tap the mic, ask *"Who is the top scorer?"*, and verify spoken output and **Stop**/**Speak** controls.
- **Web Push for Wickets:** Set `VAPID_*` keys in production, sign in, enable wicket alerts from the navbar bell, close the tab, and wait for a wicket in `demo`.

## Known Limitations

- **M3 tail latency:** Production WS integrity is complete, but occasional fan-out spreads exceed `1s` over the public internet / single-node host (details in [ARCHITECTURE.md](ARCHITECTURE.md#10-latest-production-websocket-benchmark)); sub-second delivery for every packet is not guaranteed.
- **Single-instance state (G1 unimplemented):** WebSocket rooms and the chat `5/10s` limiter run in process memory without Redis Pub/Sub.
- **Verification scope:** Automated tests mock Cloudflare AI, `web-push`, and Web Speech; live AI, real-mic, physical screen-reader, and production push delivery checks remain manual.

<details>
<summary>AI Usage Log</summary>

| Area | AI assistance | How I verified it |
| --- | --- | --- |
| Architecture & setup | Scaffolded the npm workspace layout, Express/Vite/Tailwind foundation, MongoDB Atlas connection, graceful shutdown, and architecture notes. | Reviewed project files, ran local dev/prod builds, confirmed Atlas ping and clean shutdown handling. |
| Authentication & RBAC | Implemented `User` schema, `bcrypt` hashing, HS256 JWT helpers, `authenticate`/`requireRole` middleware, auth UI routes, and the `create-admin` CLI. | Ran isolated Vitest/Supertest auth & RBAC suites and browser checks across signup, login, session restore, and `/login`/`/signup` routes. |
| Scoring engine, simulation & storage | Built the pure T5 scoring engine, transactional `Match`/`Ball` persistence, lossless gzip `BallArchive`, lease-fenced `MatchSimulator`, and match REST APIs. | Tested unit rules, concurrent transactions, archive round-trips, `remainingLegalBalls` fixes, and continuous simulator cadence on `MongoMemoryReplSet`. |
| WebSockets & live frontend | Implemented native `/ws` fan-out, ordered hot+archive replay, gap recovery, `partial`/`transition` payloads, single-serialization broadcasting, and `useLiveMatch`. | Verified with local 50-client tests, headless Chrome reconnect/tab-switch checks, and payload-size benchmarks across innings/cycle transitions. |
| Predictions & leaderboard | Built `Prediction` model, scoring/locking validation, transactional `predictionGuard` writes, idempotent settlement, cumulative leaderboard aggregation, and live UI updates. | Verified duplicate/race locking, extras/all-out/early-chase settlement, restart recovery, tie-breaking, and end-to-end live leaderboard pushes. |
| Fan chat, rate limiting & moderation | Implemented `ChatMessage` persistence, rolling `5/10s` rate limiter (`429` + `Retry-After`), Cloudflare Workers AI moderation (`422`/`503`), and real-time chat UI. | Tested burst rate limits, spoofed-field stripping, match isolation, fail-closed moderation errors, and multi-tab E2E sync with mocked AI. |
| AI commentary & innings summaries | Built the Cloudflare Workers AI client, non-blocking commentary worker with versioned sentence-template cache (`v7`), attribution checks, and `InningsSummary` (G2). | Verified validator regressions, retry/recovery behavior, `v6` live cache coverage script, and synthetic innings-summary fixtures (`--fixtures-only`). |
| Ask the Match & grounding review | Implemented deterministic DB-backed Q&A with LLM intent parsing (incl. previous bowler, over runs, last wicket, boundary leaders, wickets fallen); ChatGPT-assisted source review guided grounding fixes (pre-classification refusals, delivery-count bounds, `chase_status`-only rescue, exact summary claim options). | Added `groundingRegression.test.js` and expanded `askMatch.test.js`, inspected diffs on `askMatchService.js`, `askController.js`, and `inningsSummaryService.js`, and ran mocked-AI regression tests. |
| UI, accessibility & mobile UX | Built and refined the dark sports match centre, mobile bottom navigation, live animations, `prefers-reduced-motion`, keyboard tabs/radiogroup, modal focus traps, and 320px overflow fixes. | Inspected layouts in headless Chrome across `320px`–`1440px`, tested keyboard navigation and focus restoration, and verified zero console errors. |
| Bonus features | Implemented the Offline Scorecard PWA (manifest, icons, production SW, public-only IndexedDB), Voice Ask (`en-IN` Web Speech API), and Web Push wicket alerts (`web-push`/VAPID). | Checked offline reload/reconnect in headless Chrome, tested mocked Web Speech and mocked `web-push` flows, and confirmed `0` prod audit vulnerabilities. |
| Debugging, testing & production WS verification | Wrote unit, integration, contract, and verification scripts; analyzed latency outliers and ran read-only production WS verification (`50` clients, `3,500/3,500` frames, `10/10` reconnect recovery; latency limits documented separately). | Ran `npx --workspace=server vitest run --maxWorkers=2` (`192/192` across `24` files), `npm run build`, `npm audit --omit=dev`, and read-only production WSS checks. |
| Deployment & documentation | Created the multi-stage `Dockerfile`, `.dockerignore`, and `.deployinnignore`, audited secrets and repo hygiene, and streamlined `README.md` and `ARCHITECTURE.md` (with ChatGPT/AI-assisted walkthrough study notes outside the repo). | Confirmed Docker build/non-root startup, ran secret scans across tracked files and Git history, checked links, `git diff --check`, and `git status --short`. |

</details>

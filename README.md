# Krikbuzz Live

A mobile-first, real-time cricket match centre built for **India AI Open Round 2**.

The planned full application features a live scoreboard, ball-by-ball feed, automated cricket simulator, match predictions, leaderboard, fan chat, AI commentary, and an AI-powered Ask the Match assistant. It is designed to support 50 simultaneous WebSocket clients, deliver updates within 1 second, recover missed deliveries after reconnection, and run continuously without manual intervention.

## Tech Stack

### Currently Implemented (Tasks 1–2)
- **Frontend:** React 19, Vite, JavaScript (ES Modules), Tailwind CSS v4, Lucide React, React Router, Native Fetch API
- **Backend:** Node.js, Express.js (ES Modules), Node `http.createServer`, Mongoose 9, MongoDB Node.js Driver 7, dotenv, CORS, Helmet, nodemon
- **Database:** MongoDB Atlas (`krikbuzz_live` database verified via ping)
- **Testing:** Vitest 5, Supertest
- **Tooling:** npm Workspaces, concurrently, cross-env

### Planned (Future Tasks)
- **Authentication:** JWT and bcrypt
- **Real-time Layer:** Native WebSocket using `ws`
- **AI Features:** Groq API (commentary and Ask the Match)
- **Horizontal Scaling:** Redis Pub/Sub

## Project Structure

```text
krikbuzz-live/
├── client/
│   └── src/
│       ├── components/
│       ├── pages/
│       ├── hooks/
│       ├── services/
│       ├── context/
│       ├── utils/
│       ├── App.jsx
│       └── main.jsx
├── server/
│   ├── src/
│   │   ├── config/
│   │   ├── controllers/
│   │   ├── middleware/
│   │   ├── models/
│   │   ├── routes/
│   │   ├── services/
│   │   ├── utils/
│   │   ├── websocket/
│   │   ├── app.js
│   │   └── server.js
│   ├── tests/
│   └── .env.example
├── .gitignore
├── package.json
├── README.md
└── ARCHITECTURE.md
```

## Installation

Prerequisites:
- Node.js `^22.12.0 || ^24.0.0 || >=26.0.0` (verified on `v24.12.0`; Mongoose 9 requires `>=20.19.0` and Vitest 5 requires `^22.12.0 || ^24.0.0 || >=26.0.0`)
- npm >= 10

Install dependencies for the root workspace, client, and server in one command:

```bash
npm install
```

## Environment Configuration

Copy `server/.env.example` to `server/.env` if it does not already exist:

```env
PORT=5000
NODE_ENV=development
MONGODB_URI=
JWT_SECRET=
JWT_EXPIRES_IN=7d
CLIENT_URL=http://localhost:5173
GROQ_API_KEY=
REDIS_URL=
```

Notes:
- In **production**, `MONGODB_URI` is required — startup aborts if it is missing or unreachable.
- In **local development**, `GET /api/health` still works if `MONGODB_URI` is empty (with an explicit warning logged).
- When `MONGODB_URI` is supplied, the server connects to the `krikbuzz_live` database, verifies connectivity with a ping, and logs lifecycle events before accepting HTTP requests.
- Real `.env` files are ignored by Git. Never commit secrets.

## Available Commands

Run all commands from the repository root:

| Command | Description |
| --- | --- |
| `npm install` | Install dependencies for root, `client`, and `server` workspaces |
| `npm run dev` | Start frontend (`5173`) and backend (`5000`) concurrently |
| `npm run dev:client` | Start only the Vite React dev server |
| `npm run dev:server` | Start only the Express backend with nodemon |
| `npm run build` | Build the production frontend into `client/dist` |
| `npm start` | Start the production Express server serving `client/dist` and `/api` on one domain |
| `npm test` | Run automated Vitest + Supertest tests |

## Feature Status

| Feature | Status |
| --- | --- |
| Repository & npm workspace setup | Implemented |
| Express HTTP server with `GET /api/health` | Implemented |
| Reusable MongoDB Atlas connection (`krikbuzz_live`) with ping & lifecycle events | Implemented & verified |
| Centralized error handling, API 404, graceful shutdown | Implemented |
| Minimal React + Vite + Tailwind landing page with live health check | Implemented |
| Vite proxy for `/api` and `/ws` | Implemented |
| Vitest + Supertest health endpoint test | Implemented |
| Production build & single-origin Express static serving | Implemented |
| JWT & bcrypt authentication | Not started |
| Live scoreboard & ball-by-ball feed | Not started |
| Automated cricket simulator | Not started |
| WebSocket server (`ws`) & missed-delivery recovery | Not started |
| Predictions & leaderboard | Not started |
| Fan chat | Not started |
| AI commentary & Ask the Match (Groq) | Not started |
| Redis Pub/Sub horizontal scaling | Not started |

## AI Usage Log

| Date | Stage | How AI Was Used | Verification & Notes |
| --- | --- | --- | --- |
| 2026-12-21 | Task 1: Project Initialization | Assisted with scaffolding the npm workspace structure, Express backend foundation, React + Vite + Tailwind landing page, Vite proxy config, Vitest/Supertest health check test, `.gitignore`, and initial documentation. | All code reviewed and verified locally via automated tests, production build, and live dev/prod health checks. |
| 2026-12-21 | Security Audit & Upgrades | Investigated `npm audit` findings and, after approval, upgraded `mongoose` (`^9.13.6`) and `vitest` (`^5.1.2`) without `--force`. | Verified `npm audit --omit=dev` shows 0 vulnerabilities; `npm test`, `npm run build`, and servers passed. |
| 2026-12-21 | Task 2: MongoDB Atlas Integration | Hardened `server/src/config/db.js` (explicit `krikbuzz_live` database name, reuse check, lifecycle listeners, sanitized error logs, ping check, required in production) and graceful shutdown handling in `server/src/server.js`. | Verified live Atlas connection, ping (`{"ok":true,"dbName":"krikbuzz_live"}`), 0 dummy collections created, production missing-URI failure, dev fallback warning, `SIGTERM` graceful shutdown, `npm test`, and `npm run build`. |

# Krikbuzz Live

A mobile-first, real-time cricket match centre built for **India AI Open Round 2**.

The planned full application features a live scoreboard, ball-by-ball feed, automated cricket simulator, match predictions, leaderboard, fan chat, AI commentary, and an AI-powered Ask the Match assistant. It is designed to support 50 simultaneous WebSocket clients, deliver updates within 1 second, recover missed deliveries after reconnection, and run continuously without manual intervention.

## Tech Stack

### Currently Implemented (Task 1)
- **Frontend:** React 19, Vite, JavaScript (ES Modules), Tailwind CSS v4, Lucide React, React Router, Native Fetch API
- **Backend:** Node.js, Express.js (ES Modules), Node `http.createServer`, Mongoose (connection layer ready), dotenv, CORS, Helmet, nodemon
- **Testing:** Vitest, Supertest
- **Tooling:** npm Workspaces, concurrently, cross-env

### Planned (Future Tasks)
- **Database:** MongoDB Atlas (active connection once `MONGODB_URI` is configured)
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
- `GET /api/health` works in local development even when `MONGODB_URI` is empty. When `MONGODB_URI` is not configured, the server logs a clear warning and skips the database connection.
- When `MONGODB_URI` is supplied, the server validates the connection explicitly and aborts startup if MongoDB cannot be reached.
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
| Reusable MongoDB connection helper | Implemented (unconfigured locally until `MONGODB_URI` is set) |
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

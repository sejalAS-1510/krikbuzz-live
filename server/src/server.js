import http from 'node:http';
import app from './app.js';
import { env } from './config/env.js';
import { connectDB, disconnectDB } from './config/db.js';

const server = http.createServer(app);
let isShuttingDown = false;

const shutdown = async (signal) => {
  if (isShuttingDown) {
    return;
  }
  isShuttingDown = true;
  console.log(`\n[Server] Received ${signal}. Shutting down gracefully...`);

  const forceExitTimer = setTimeout(() => {
    console.error('[Server] Forced shutdown after timeout.');
    process.exit(1);
  }, 10000);
  forceExitTimer.unref();

  server.close(async (closeError) => {
    if (closeError) {
      console.error('[Server] Error closing HTTP server:', closeError.message);
    } else {
      console.log('[Server] HTTP server closed.');
    }

    try {
      await disconnectDB();
      clearTimeout(forceExitTimer);
      process.exit(closeError ? 1 : 0);
    } catch (dbError) {
      console.error('[DB] Error during disconnect:', dbError.message);
      clearTimeout(forceExitTimer);
      process.exit(1);
    }
  });
};

const startServer = async () => {
  try {
    await connectDB();

    server.listen(env.port, () => {
      console.log(
        `[Server] Krikbuzz Live API listening on http://localhost:${env.port} (${env.nodeEnv})`
      );
    });
  } catch (error) {
    console.error('[Server] Startup aborted:', error.message);
    process.exit(1);
  }
};

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

startServer();

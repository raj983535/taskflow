import { app } from "./app.js";
import { config } from "./config/config.js";
import { closePool } from "./db/pool.js";

const server = app.listen(config.PORT, () => {
  console.log(`TaskFlow API listening on port ${config.PORT} [${config.NODE_ENV}]`);
});

let isShuttingDown = false;

export const shutdown = (signal: string) => {
  if (isShuttingDown) {
    return;
  }
  isShuttingDown = true;
  console.log(`Received ${signal}. Gracefully shutting down...`);

  // Fallback deadline: force process termination if connections do not close within 10s
  const forceExitTimer = setTimeout(() => {
    console.error("Forced shutdown deadline exceeded. Exiting process.");
    process.exit(1);
  }, 10000);
  forceExitTimer.unref();

  server.close(async (err) => {
    if (err) {
      console.error("Error encountered while closing HTTP server:", err);
      process.exit(1);
    }
    console.log("HTTP server closed cleanly.");
    try {
      await closePool();
      console.log("PostgreSQL connection pool closed cleanly.");
    } catch (poolErr) {
      console.error("Error encountered while closing PostgreSQL pool:", poolErr);
      process.exit(1);
    }
    process.exit(0);
  });
};

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));

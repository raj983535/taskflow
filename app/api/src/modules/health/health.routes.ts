import { Router, Request, Response } from "express";
import { checkDatabaseHealth, DatabaseHealthResult } from "../../db/pool.js";

export type DatabaseHealthChecker = () => Promise<DatabaseHealthResult>;

/**
 * Creates the health check router with an injectable database health checker for testing.
 */
export function createHealthRouter(
  checkDb: DatabaseHealthChecker = () => checkDatabaseHealth()
): Router {
  const router = Router();

  /**
   * GET /health/live
   * Liveness probe: Confirms that the Node.js process and HTTP listener are running.
   * Kept strictly independent of external dependencies and sessions.
   */
  router.get("/live", (_req: Request, res: Response) => {
    res.status(200).json({ status: "alive" });
  });

  /**
   * GET /health/ready
   * Dependency readiness probe: Confirms that the Express application and its
   * PostgreSQL connection pool can reach the database (`SELECT 1`).
   */
  router.get("/ready", async (_req: Request, res: Response) => {
    const dbHealth = await checkDb();
    const timestamp = new Date().toISOString();

    if (dbHealth.connected) {
      res.status(200).json({
        status: "ready",
        stage: "stage-2-database",
        database: "connected",
        latencyMs: dbHealth.latencyMs,
        timestamp,
      });
      return;
    }

    res.status(503).json({
      status: "not_ready",
      stage: "stage-2-database",
      database: dbHealth.configured ? "unreachable" : "unconfigured",
      timestamp,
    });
  });

  return router;
}

export const healthRouter = createHealthRouter();

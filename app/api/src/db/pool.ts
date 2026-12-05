import { Pool, PoolConfig } from "pg";
import { config } from "../config/config.js";

let poolInstance: Pool | null = null;

/**
 * Determines whether TLS/SSL should be enabled for the given PostgreSQL connection string.
 * Neon and production databases require SSL; local loopback connections may omit it unless sslmode=require is set.
 */
export function buildPoolConfig(connectionString: string): PoolConfig {
  const url = new URL(connectionString);
  const sslMode = url.searchParams.get("sslmode");
  const requiresSsl =
    sslMode === "require" ||
    sslMode === "verify-full" ||
    sslMode === "verify-ca" ||
    url.hostname.endsWith(".neon.tech") ||
    config.NODE_ENV === "production";

  return {
    connectionString,
    ssl: requiresSsl ? { rejectUnauthorized: true } : undefined,
    max: 10,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 10000,
  };
}

/**
 * Returns the shared PostgreSQL connection pool, or null if DATABASE_URL is not configured.
 */
export function getPool(): Pool | null {
  if (!config.DATABASE_URL) {
    return null;
  }

  if (!poolInstance) {
    poolInstance = new Pool(buildPoolConfig(config.DATABASE_URL));
    poolInstance.on("error", (err) => {
      console.error("Unexpected PostgreSQL idle client error:", err.message);
    });
  }

  return poolInstance;
}

export interface DatabaseHealthResult {
  configured: boolean;
  connected: boolean;
  latencyMs?: number;
  error?: string;
}

/**
 * Verifies database connectivity by acquiring a client and running `SELECT 1`.
 */
export async function checkDatabaseHealth(
  poolOverride?: Pool | null
): Promise<DatabaseHealthResult> {
  const pool = poolOverride !== undefined ? poolOverride : getPool();
  if (!pool) {
    return {
      configured: false,
      connected: false,
      error: "DATABASE_URL is not configured",
    };
  }

  const start = Date.now();
  try {
    await pool.query("SELECT 1");
    return {
      configured: true,
      connected: true,
      latencyMs: Date.now() - start,
    };
  } catch (err) {
    return {
      configured: true,
      connected: false,
      error: err instanceof Error ? err.message : "Database connection failed",
    };
  }
}

/**
 * Gracefully closes the shared PostgreSQL connection pool if initialized.
 */
export async function closePool(): Promise<void> {
  if (poolInstance) {
    const closing = poolInstance;
    poolInstance = null;
    await closing.end();
  }
}

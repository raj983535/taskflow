import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Pool } from "pg";
import { getPool, closePool } from "./pool.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Default migrations folder: <repo-root>/database/migrations
const DEFAULT_MIGRATIONS_DIR = path.resolve(__dirname, "../../../../database/migrations");

export interface MigrationSummary {
  applied: string[];
  skipped: string[];
}

/**
 * Applies all unapplied `.sql` migration files in alphabetical order inside individual transactions.
 */
export async function runMigrations(
  pool: Pool,
  migrationsDir: string = DEFAULT_MIGRATIONS_DIR
): Promise<MigrationSummary> {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      filename TEXT PRIMARY KEY,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);

  const entries = await fs.readdir(migrationsDir, { withFileTypes: true });
  const migrationFiles = entries
    .filter((entry) => entry.isFile() && entry.name.endsWith(".sql"))
    .map((entry) => entry.name)
    .sort((a, b) => a.localeCompare(b));

  const existingResult = await pool.query<{ filename: string }>(
    "SELECT filename FROM schema_migrations"
  );
  const appliedSet = new Set(existingResult.rows.map((row) => row.filename));

  const applied: string[] = [];
  const skipped: string[] = [];

  for (const filename of migrationFiles) {
    if (appliedSet.has(filename)) {
      skipped.push(filename);
      continue;
    }

    const filePath = path.join(migrationsDir, filename);
    const sql = await fs.readFile(filePath, "utf8");

    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      await client.query(sql);
      await client.query("INSERT INTO schema_migrations (filename) VALUES ($1)", [filename]);
      await client.query("COMMIT");
      applied.push(filename);
    } catch (err) {
      await client.query("ROLLBACK");
      throw new Error(
        `Migration "${filename}" failed: ${err instanceof Error ? err.message : String(err)}`
      );
    } finally {
      client.release();
    }
  }

  return { applied, skipped };
}

async function main() {
  const pool = getPool();
  if (!pool) {
    console.error("Cannot run migrations: DATABASE_URL is not configured in app/api/.env");
    process.exit(1);
  }

  try {
    const summary = await runMigrations(pool);
    console.log(
      `Migrations complete. Applied: ${summary.applied.length}, Already applied: ${summary.skipped.length}`
    );
    for (const file of summary.applied) {
      console.log(`  + ${file}`);
    }
  } finally {
    await closePool();
  }
}

const isDirectExecution =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename);

if (isDirectExecution) {
  main().catch((err) => {
    console.error("Migration runner failed:", err instanceof Error ? err.message : err);
    process.exit(1);
  });
}

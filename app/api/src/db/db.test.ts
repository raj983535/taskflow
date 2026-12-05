import { test, describe } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import type { Pool } from "pg";
import { buildPoolConfig, checkDatabaseHealth } from "./pool.js";
import { runMigrations } from "./migrate.js";

describe("Database Pool and Health Helpers", () => {
  test("buildPoolConfig enables SSL for Neon hosts and sslmode=require", () => {
    const neonCfg = buildPoolConfig(
      "postgresql://user:pass@ep-demo.us-east-1.aws.neon.tech/neondb?sslmode=require"
    );
    assert.deepEqual(neonCfg.ssl, { rejectUnauthorized: true });
    assert.equal(neonCfg.max, 10);

    const localSslCfg = buildPoolConfig(
      "postgresql://user:pass@localhost:5432/taskflow?sslmode=require"
    );
    assert.deepEqual(localSslCfg.ssl, { rejectUnauthorized: true });
  });

  test("buildPoolConfig omits SSL for plain local connections in non-production", () => {
    const localCfg = buildPoolConfig("postgresql://user:pass@localhost:5432/taskflow");
    assert.equal(localCfg.ssl, undefined);
  });

  test("checkDatabaseHealth reports unconfigured when pool is null", async () => {
    const result = await checkDatabaseHealth(null);
    assert.equal(result.configured, false);
    assert.equal(result.connected, false);
    assert.ok(result.error);
  });

  test("checkDatabaseHealth reports connected when SELECT 1 succeeds", async () => {
    const mockPool = {
      query: async () => ({ rows: [{ "?column?": 1 }] }),
    } as unknown as Pool;

    const result = await checkDatabaseHealth(mockPool);
    assert.equal(result.configured, true);
    assert.equal(result.connected, true);
    assert.equal(typeof result.latencyMs, "number");
  });

  test("checkDatabaseHealth reports disconnected when query throws", async () => {
    const mockPool = {
      query: async () => {
        throw new Error("Connection timeout");
      },
    } as unknown as Pool;

    const result = await checkDatabaseHealth(mockPool);
    assert.equal(result.configured, true);
    assert.equal(result.connected, false);
    assert.equal(result.error, "Connection timeout");
  });
});

describe("Database Migration Runner", () => {
  test("applies unapplied SQL migrations in alphabetical order and skips already applied ones", async () => {
    const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), "taskflow-migrations-"));
    try {
      await fs.writeFile(path.join(tempDir, "002_second.sql"), "CREATE TABLE b (id INT);", "utf8");
      await fs.writeFile(path.join(tempDir, "001_first.sql"), "CREATE TABLE a (id INT);", "utf8");

      const executedQueries: string[] = [];
      const applied = new Set<string>(["001_first.sql"]);

      const mockClient = {
        query: async (sql: string, params?: unknown[]) => {
          executedQueries.push(sql);
          if (sql.startsWith("INSERT INTO schema_migrations") && params?.[0]) {
            applied.add(String(params[0]));
          }
          return { rows: [] };
        },
        release: () => {},
      };

      const mockPool = {
        query: async (sql: string) => {
          if (sql.includes("SELECT filename FROM schema_migrations")) {
            return { rows: Array.from(applied).map((filename) => ({ filename })) };
          }
          return { rows: [] };
        },
        connect: async () => mockClient,
      } as unknown as Pool;

      const summary = await runMigrations(mockPool, tempDir);
      assert.deepEqual(summary.skipped, ["001_first.sql"]);
      assert.deepEqual(summary.applied, ["002_second.sql"]);
      assert.ok(executedQueries.includes("BEGIN"));
      assert.ok(executedQueries.includes("CREATE TABLE b (id INT);"));
      assert.ok(executedQueries.includes("COMMIT"));
    } finally {
      await fs.rm(tempDir, { recursive: true, force: true });
    }
  });

  test("rolls back transaction when a migration SQL statement fails", async () => {
    const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), "taskflow-migrations-fail-"));
    try {
      await fs.writeFile(path.join(tempDir, "001_broken.sql"), "INVALID SQL;", "utf8");

      const executedQueries: string[] = [];
      const mockClient = {
        query: async (sql: string) => {
          executedQueries.push(sql);
          if (sql === "INVALID SQL;") {
            throw new Error("syntax error at or near INVALID");
          }
          return { rows: [] };
        },
        release: () => {},
      };

      const mockPool = {
        query: async (sql: string) => {
          if (sql.includes("SELECT filename FROM schema_migrations")) {
            return { rows: [] };
          }
          return { rows: [] };
        },
        connect: async () => mockClient,
      } as unknown as Pool;

      await assert.rejects(() => runMigrations(mockPool, tempDir), /Migration "001_broken\.sql" failed/);
      assert.ok(executedQueries.includes("BEGIN"));
      assert.ok(executedQueries.includes("ROLLBACK"));
      assert.equal(executedQueries.includes("COMMIT"), false);
    } finally {
      await fs.rm(tempDir, { recursive: true, force: true });
    }
  });
});

import { test, describe, before, after } from "node:test";
import assert from "node:assert/strict";
import { Server } from "node:http";
import express from "express";
import { app } from "../../app.js";
import { createHealthRouter } from "./health.routes.js";

interface RootResponse {
  name: string;
  status: string;
  endpoints: {
    healthLive: string;
    healthReady: string;
  };
}

interface LiveResponse {
  status: string;
}

interface ReadyResponse {
  status: string;
  stage: string;
  database: string;
  latencyMs?: number;
  timestamp: string;
}

interface ErrorResponse {
  message: string;
}

describe("API Health and Route Endpoints", () => {
  let server: Server;
  let baseUrl: string;

  before(async () => {
    await new Promise<void>((resolve) => {
      // Ephemeral port 0 prevents port collisions in tests
      server = app.listen(0, () => {
        const address = server.address();
        if (address && typeof address === "object") {
          baseUrl = `http://localhost:${address.port}`;
        }
        resolve();
      });
    });
  });

  after(async () => {
    await new Promise<void>((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
  });

  test("GET / returns 200 with online status and endpoint directory", async () => {
    const res = await fetch(`${baseUrl}/`);
    assert.equal(res.status, 200);
    const data = (await res.json()) as RootResponse;
    assert.equal(data.name, "TaskFlow API");
    assert.equal(data.status, "online");
    assert.equal(typeof data.endpoints, "object");
    assert.equal(data.endpoints.healthLive, "/health/live");
    assert.equal(data.endpoints.healthReady, "/health/ready");
  });

  test("GET /health/live returns 200 with status alive", async () => {
    const res = await fetch(`${baseUrl}/health/live`);
    assert.equal(res.status, 200);
    const data = (await res.json()) as LiveResponse;
    assert.equal(data.status, "alive");
  });

  test("GET /non-existent-route returns 404 with structured JSON", async () => {
    const res = await fetch(`${baseUrl}/non-existent-route`);
    assert.equal(res.status, 404);
    const data = (await res.json()) as ErrorResponse;
    assert.equal(data.message, "Route not found.");
  });

  test("Security headers are present in responses", async () => {
    const res = await fetch(`${baseUrl}/health/live`);
    // Helmet disables X-Powered-By and adds security headers
    assert.equal(res.headers.get("x-powered-by"), null);
    assert.ok(res.headers.get("x-content-type-options"));
  });

  describe("GET /health/ready dependency checks", () => {
    async function requestReadyWithChecker(
      checker: Parameters<typeof createHealthRouter>[0]
    ): Promise<{ status: number; body: ReadyResponse }> {
      const testApp = express();
      testApp.use("/health", createHealthRouter(checker));
      const testServer = await new Promise<Server>((resolve) => {
        const s = testApp.listen(0, () => resolve(s));
      });
      try {
        const address = testServer.address();
        const port = address && typeof address === "object" ? address.port : 0;
        const res = await fetch(`http://localhost:${port}/health/ready`);
        const body = (await res.json()) as ReadyResponse;
        return { status: res.status, body };
      } finally {
        await new Promise<void>((resolve, reject) => {
          testServer.close((err) => (err ? reject(err) : resolve()));
        });
      }
    }

    test("returns 200 when database is connected", async () => {
      const { status, body } = await requestReadyWithChecker(async () => ({
        configured: true,
        connected: true,
        latencyMs: 12,
      }));
      assert.equal(status, 200);
      assert.equal(body.status, "ready");
      assert.equal(body.stage, "stage-2-database");
      assert.equal(body.database, "connected");
      assert.equal(body.latencyMs, 12);
      assert.ok(body.timestamp);
    });

    test("returns 503 when database is unreachable", async () => {
      const { status, body } = await requestReadyWithChecker(async () => ({
        configured: true,
        connected: false,
        error: "Connection refused",
      }));
      assert.equal(status, 503);
      assert.equal(body.status, "not_ready");
      assert.equal(body.stage, "stage-2-database");
      assert.equal(body.database, "unreachable");
      assert.ok(body.timestamp);
    });

    test("returns 503 when database is unconfigured", async () => {
      const { status, body } = await requestReadyWithChecker(async () => ({
        configured: false,
        connected: false,
        error: "DATABASE_URL is not configured",
      }));
      assert.equal(status, 503);
      assert.equal(body.status, "not_ready");
      assert.equal(body.stage, "stage-2-database");
      assert.equal(body.database, "unconfigured");
      assert.ok(body.timestamp);
    });
  });
});

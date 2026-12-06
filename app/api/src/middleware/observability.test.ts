import { test, describe, before, after } from "node:test";
import assert from "node:assert/strict";
import { Server } from "node:http";
import { createApp } from "../app.js";
import { formatLogEntry, redactSensitive } from "../shared/logger.js";

describe("Observability Logger and Secret Redaction", () => {
  test("redactSensitive masks passwords, tokens, cookies, and connection strings", () => {
    const sanitized = redactSensitive({
      requestId: "req-123",
      password: "super-secret-password",
      nested: {
        tokenHash: "abc123",
        DATABASE_URL: "postgresql://user:pass@host/db",
        statusCode: 200,
      },
    }) as Record<string, unknown>;

    assert.equal(sanitized.requestId, "req-123");
    assert.equal(sanitized.password, "[REDACTED]");
    const nested = sanitized.nested as Record<string, unknown>;
    assert.equal(nested.tokenHash, "[REDACTED]");
    assert.equal(nested.DATABASE_URL, "[REDACTED]");
    assert.equal(nested.statusCode, 200);
  });

  test("formatLogEntry produces valid JSON with timestamp, level, and redacted metadata", () => {
    const raw = formatLogEntry("info", "Test event", {
      authorization: "Bearer secret-jwt",
      path: "/api/tasks",
    });
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    assert.equal(parsed.level, "info");
    assert.equal(parsed.message, "Test event");
    assert.equal(parsed.authorization, "[REDACTED]");
    assert.equal(parsed.path, "/api/tasks");
    assert.ok(parsed.timestamp);
  });
});

describe("Request Correlation IDs and Auth Rate Limiting", () => {
  let server: Server;
  let baseUrl: string;

  before(async () => {
    const app = createApp({ authRateLimitMax: 2 });
    await new Promise<void>((resolve) => {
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

  test("assigns X-Request-Id and echoes valid incoming request IDs", async () => {
    const res1 = await fetch(`${baseUrl}/health/live`);
    assert.ok(res1.headers.get("x-request-id"));

    const res2 = await fetch(`${baseUrl}/health/live`, {
      headers: { "x-request-id": "trace-abc-12345" },
    });
    assert.equal(res2.headers.get("x-request-id"), "trace-abc-12345");

    const res3 = await fetch(`${baseUrl}/health/live`, {
      headers: { "x-request-id": "bad id with spaces!" },
    });
    assert.notEqual(res3.headers.get("x-request-id"), "bad id with spaces!");
  });

  test("rate limits repeated auth attempts with 429 and Retry-After", async () => {
    const req1 = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "invalid" }),
    });
    assert.equal(req1.status, 400);
    assert.equal(req1.headers.get("x-ratelimit-limit"), "2");
    assert.equal(req1.headers.get("x-ratelimit-remaining"), "1");

    const req2 = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "invalid" }),
    });
    assert.equal(req2.status, 400);
    assert.equal(req2.headers.get("x-ratelimit-remaining"), "0");

    const req3 = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "invalid" }),
    });
    assert.equal(req3.status, 429);
    assert.ok(req3.headers.get("retry-after"));
  });
});

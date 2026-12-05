import { test, describe, before, after } from "node:test";
import assert from "node:assert/strict";
import { Server } from "node:http";
import { randomUUID } from "node:crypto";
import { createApp } from "../../app.js";
import {
  generateSessionToken,
  hashPassword,
  hashSessionToken,
  verifyPassword,
} from "./auth.crypto.js";
import type { AuthRepository, PublicUser, StoredUser } from "./auth.types.js";

function createInMemoryAuthRepo(): AuthRepository {
  const usersByEmail = new Map<string, StoredUser>();
  const usersById = new Map<string, StoredUser>();
  const sessions = new Map<string, { id: string; userId: string; expiresAt: Date }>();

  return {
    async findUserByEmail(email: string) {
      return usersByEmail.get(email) ?? null;
    },
    async createUser({ email, passwordHash, name, role }): Promise<PublicUser> {
      const user: StoredUser = {
        id: randomUUID(),
        email,
        name,
        role,
        passwordHash,
        createdAt: new Date().toISOString(),
      };
      usersByEmail.set(email, user);
      usersById.set(user.id, user);
      const { passwordHash: _omitted, ...publicUser } = user;
      return publicUser;
    },
    async createSession({ userId, tokenHash, expiresAt }): Promise<string> {
      const id = randomUUID();
      sessions.set(tokenHash, { id, userId, expiresAt });
      return id;
    },
    async findActiveSessionUser(tokenHash: string) {
      const session = sessions.get(tokenHash);
      if (!session || session.expiresAt <= new Date()) {
        return null;
      }
      const user = usersById.get(session.userId);
      if (!user) {
        return null;
      }
      const { passwordHash: _omitted, ...publicUser } = user;
      return { sessionId: session.id, user: publicUser };
    },
    async deleteSessionByTokenHash(tokenHash: string) {
      sessions.delete(tokenHash);
    },
    async updateUserName(userId: string, name: string): Promise<PublicUser | null> {
      const existing = usersById.get(userId);
      if (!existing) {
        return null;
      }
      existing.name = name;
      const { passwordHash: _omitted, ...publicUser } = existing;
      return publicUser;
    },
  };
}

function extractCookieHeader(setCookie: string | null): string {
  assert.ok(setCookie, "Expected Set-Cookie header");
  return setCookie.split(";")[0];
}

describe("Auth Crypto Helpers", () => {
  test("hashPassword uses unique random salts and verifyPassword validates correctly", async () => {
    const hash1 = await hashPassword("StrongPass123!");
    const hash2 = await hashPassword("StrongPass123!");
    assert.notEqual(hash1, hash2);
    assert.equal(await verifyPassword("StrongPass123!", hash1), true);
    assert.equal(await verifyPassword("WrongPassword", hash1), false);
    assert.equal(await verifyPassword("StrongPass123!", "malformed-hash"), false);
  });

  test("generateSessionToken and hashSessionToken produce expected hex strings", () => {
    const token1 = generateSessionToken();
    const token2 = generateSessionToken();
    assert.equal(token1.length, 64);
    assert.notEqual(token1, token2);
    assert.equal(hashSessionToken(token1), hashSessionToken(token1));
    assert.equal(hashSessionToken(token1).length, 64);
  });
});

describe("Auth HTTP Endpoints (/api/auth)", () => {
  let server: Server;
  let baseUrl: string;

  before(async () => {
    const app = createApp({ authRepo: createInMemoryAuthRepo() });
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

  test("register, me, login, and logout flow works end-to-end", async () => {
    // 1. Unauthenticated /me returns 401
    const unauthMe = await fetch(`${baseUrl}/api/auth/me`);
    assert.equal(unauthMe.status, 401);

    // 2. Register new user
    const regRes = await fetch(`${baseUrl}/api/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "Alice@Example.com",
        password: "Password123!",
        name: "Alice",
      }),
    });
    assert.equal(regRes.status, 201);
    const setCookie = regRes.headers.get("set-cookie");
    assert.ok(setCookie?.includes("HttpOnly"));
    const cookie = extractCookieHeader(setCookie);
    const regData = (await regRes.json()) as { user: PublicUser & { passwordHash?: string } };
    assert.equal(regData.user.email, "alice@example.com");
    assert.equal(regData.user.name, "Alice");
    assert.equal(regData.user.passwordHash, undefined);

    // 3. Duplicate registration returns 409
    const dupRes = await fetch(`${baseUrl}/api/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "alice@example.com",
        password: "Password123!",
      }),
    });
    assert.equal(dupRes.status, 409);

    // 4. Authenticated /me returns 200
    const meRes = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Cookie: cookie },
    });
    assert.equal(meRes.status, 200);
    const meData = (await meRes.json()) as { user: PublicUser };
    assert.equal(meData.user.email, "alice@example.com");

    // 5. Logout revokes session
    const logoutRes = await fetch(`${baseUrl}/api/auth/logout`, {
      method: "POST",
      headers: { Cookie: cookie },
    });
    assert.equal(logoutRes.status, 204);

    const meAfterLogout = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Cookie: cookie },
    });
    assert.equal(meAfterLogout.status, 401);

    // 6. Login with wrong password returns 401
    const badLogin = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "alice@example.com",
        password: "WrongPassword!",
      }),
    });
    assert.equal(badLogin.status, 401);

    // 7. Login with valid password succeeds
    const goodLogin = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "alice@example.com",
        password: "Password123!",
      }),
    });
    assert.equal(goodLogin.status, 200);
    const loginCookie = extractCookieHeader(goodLogin.headers.get("set-cookie"));
    const meAfterLogin = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Cookie: loginCookie },
    });
    assert.equal(meAfterLogin.status, 200);

    // 8. Update profile name via PATCH /api/auth/me
    const patchProfile = await fetch(`${baseUrl}/api/auth/me`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Cookie: loginCookie },
      body: JSON.stringify({ name: "Alice Updated" }),
    });
    assert.equal(patchProfile.status, 200);
    const updatedProfileData = (await patchProfile.json()) as { user: PublicUser };
    assert.equal(updatedProfileData.user.name, "Alice Updated");
  });

  test("register rejects invalid input with 400 and field details", async () => {
    const res = await fetch(`${baseUrl}/api/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "not-an-email",
        password: "short",
      }),
    });
    assert.equal(res.status, 400);
    const body = (await res.json()) as { message: string; details: Array<{ field: string }> };
    assert.ok(body.message);
    assert.ok(Array.isArray(body.details));
    assert.ok(body.details.some((d) => d.field === "email"));
    assert.ok(body.details.some((d) => d.field === "password"));
  });
});

import { test, describe, before, after } from "node:test";
import assert from "node:assert/strict";
import { Server } from "node:http";
import { randomUUID } from "node:crypto";
import { createApp } from "../../app.js";
import {
  DESIGNATED_ADMIN_EMAIL,
  type AuthRepository,
  type PublicUser,
  type StoredUser,
} from "../auth/auth.types.js";
import type { AdminOverviewResponse, AdminRepository } from "./admin.types.js";

function createInMemoryAdminTestRepos(): {
  authRepo: AuthRepository;
  adminRepo: AdminRepository;
} {
  const usersByEmail = new Map<string, StoredUser>();
  const usersById = new Map<string, StoredUser>();
  const sessions = new Map<string, { id: string; userId: string; expiresAt: Date }>();

  const authRepo: AuthRepository = {
    async findUserByEmail(email) {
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
    async createSession({ userId, tokenHash, expiresAt }) {
      const id = randomUUID();
      sessions.set(tokenHash, { id, userId, expiresAt });
      return id;
    },
    async findActiveSessionUser(tokenHash) {
      const session = sessions.get(tokenHash);
      if (!session || session.expiresAt <= new Date()) {
        return null;
      }
      const user = usersById.get(session.userId);
      if (!user) return null;
      const { passwordHash: _omitted, ...publicUser } = user;
      return { sessionId: session.id, user: publicUser };
    },
    async deleteSessionByTokenHash(tokenHash) {
      sessions.delete(tokenHash);
    },
    async updateUserName(userId, name) {
      const existing = usersById.get(userId);
      if (!existing) return null;
      existing.name = name;
      const { passwordHash: _omitted, ...publicUser } = existing;
      return publicUser;
    },
  };

  const adminRepo: AdminRepository = {
    async getOverview(): Promise<AdminOverviewResponse> {
      const users = Array.from(usersById.values()).map((u) => ({
        id: u.id,
        email: u.email,
        name: u.name,
        role: u.role,
        createdAt: u.createdAt,
        taskCount: 0,
      }));
      return {
        stats: {
          totalUsers: users.length,
          totalTasks: 0,
          todoTasks: 0,
          inProgressTasks: 0,
          completedTasks: 0,
        },
        users,
      };
    },
  };

  return { authRepo, adminRepo };
}

describe("Admin RBAC Endpoints (/api/admin)", () => {
  let server: Server;
  let baseUrl: string;

  before(async () => {
    const { authRepo, adminRepo } = createInMemoryAdminTestRepos();
    const app = createApp({ authRepo, adminRepo });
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

  test("rejects unauthenticated requests with 401", async () => {
    const res = await fetch(`${baseUrl}/api/admin/overview`);
    assert.equal(res.status, 401);
  });

  test("ignores client-supplied role on register and blocks non-admin users with 403", async () => {
    const regRes = await fetch(`${baseUrl}/api/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "regular@example.com",
        password: "Password123!",
        role: "admin",
      }),
    });
    assert.equal(regRes.status, 201);
    const { user } = (await regRes.json()) as { user: PublicUser };
    assert.equal(user.role, "user");

    const cookie = regRes.headers.get("set-cookie")!.split(";")[0];
    const adminRes = await fetch(`${baseUrl}/api/admin/overview`, {
      headers: { Cookie: cookie },
    });
    assert.equal(adminRes.status, 403);
  });

  test("grants admin role and overview access exclusively to designated admin email", async () => {
    const regRes = await fetch(`${baseUrl}/api/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: DESIGNATED_ADMIN_EMAIL.toUpperCase(),
        password: "AdminPassword123!",
        name: "Sahil Raj",
      }),
    });
    assert.equal(regRes.status, 201);
    const { user } = (await regRes.json()) as { user: PublicUser };
    assert.equal(user.email, DESIGNATED_ADMIN_EMAIL);
    assert.equal(user.role, "admin");

    const cookie = regRes.headers.get("set-cookie")!.split(";")[0];
    const adminRes = await fetch(`${baseUrl}/api/admin/overview`, {
      headers: { Cookie: cookie },
    });
    assert.equal(adminRes.status, 200);
    const overview = (await adminRes.json()) as AdminOverviewResponse;
    assert.equal(overview.stats.totalUsers, 2);
    assert.equal(overview.users.length, 2);
    assert.equal((overview.users[0] as unknown as { passwordHash?: string }).passwordHash, undefined);
  });
});

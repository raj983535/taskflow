import { test, describe, before, after } from "node:test";
import assert from "node:assert/strict";
import { Server } from "node:http";
import { randomUUID } from "node:crypto";
import { createApp } from "../../app.js";
import type { AuthRepository, PublicUser, StoredUser } from "../auth/auth.types.js";
import type { TaskRecord, TasksRepository, TaskStatus } from "./tasks.types.js";

function createInMemoryRepos(): { authRepo: AuthRepository; tasksRepo: TasksRepository } {
  const usersByEmail = new Map<string, StoredUser>();
  const usersById = new Map<string, StoredUser>();
  const sessions = new Map<string, { id: string; userId: string; expiresAt: Date }>();
  const tasks = new Map<string, TaskRecord>();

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
      if (!user) {
        return null;
      }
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

  const tasksRepo: TasksRepository = {
    async listTasksByUser(userId: string, status?: TaskStatus) {
      return Array.from(tasks.values()).filter(
        (t) => t.userId === userId && (status === undefined || t.status === status)
      );
    },
    async createTask(userId, input) {
      const now = new Date().toISOString();
      const task: TaskRecord = {
        id: randomUUID(),
        userId,
        title: input.title,
        description: input.description,
        status: input.status,
        priority: input.priority,
        dueDate: input.dueDate,
        createdAt: now,
        updatedAt: now,
      };
      tasks.set(task.id, task);
      return task;
    },
    async updateTaskForUser(taskId, userId, input) {
      const existing = tasks.get(taskId);
      if (!existing || existing.userId !== userId) {
        return null;
      }
      const updated: TaskRecord = {
        ...existing,
        ...input,
        updatedAt: new Date().toISOString(),
      };
      tasks.set(taskId, updated);
      return updated;
    },
    async deleteTaskForUser(taskId, userId) {
      const existing = tasks.get(taskId);
      if (!existing || existing.userId !== userId) {
        return false;
      }
      tasks.delete(taskId);
      return true;
    },
  };

  return { authRepo, tasksRepo };
}

describe("Tasks CRUD and Ownership Endpoints (/api/tasks)", () => {
  let server: Server;
  let baseUrl: string;
  let userACookie: string;
  let userBCookie: string;

  before(async () => {
    const { authRepo, tasksRepo } = createInMemoryRepos();
    const app = createApp({ authRepo, tasksRepo });
    await new Promise<void>((resolve) => {
      server = app.listen(0, () => {
        const address = server.address();
        if (address && typeof address === "object") {
          baseUrl = `http://localhost:${address.port}`;
        }
        resolve();
      });
    });

    const regA = await fetch(`${baseUrl}/api/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "usera@example.com", password: "Password123!" }),
    });
    userACookie = regA.headers.get("set-cookie")!.split(";")[0];

    const regB = await fetch(`${baseUrl}/api/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "userb@example.com", password: "Password123!" }),
    });
    userBCookie = regB.headers.get("set-cookie")!.split(";")[0];
  });

  after(async () => {
    await new Promise<void>((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
  });

  test("rejects unauthenticated access to /api/tasks", async () => {
    const res = await fetch(`${baseUrl}/api/tasks`);
    assert.equal(res.status, 401);
  });

  test("supports full CRUD lifecycle and isolates tasks between users", async () => {
    // 1. User A creates a task
    const createRes = await fetch(`${baseUrl}/api/tasks`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: userACookie },
      body: JSON.stringify({
        title: "Build Stage 3 API",
        description: "Auth and Task CRUD",
        priority: "high",
        dueDate: "2026-12-31",
      }),
    });
    assert.equal(createRes.status, 201);
    const { task } = (await createRes.json()) as { task: TaskRecord };
    assert.equal(task.title, "Build Stage 3 API");
    assert.equal(task.status, "todo");
    assert.equal(task.priority, "high");
    assert.equal(task.dueDate, "2026-12-31");

    // 2. User A sees the task; User B sees empty list
    const listA = await fetch(`${baseUrl}/api/tasks?status=todo`, {
      headers: { Cookie: userACookie },
    });
    assert.equal(listA.status, 200);
    const listAData = (await listA.json()) as { tasks: TaskRecord[] };
    assert.equal(listAData.tasks.length, 1);

    const listB = await fetch(`${baseUrl}/api/tasks`, {
      headers: { Cookie: userBCookie },
    });
    assert.equal(listB.status, 200);
    const listBData = (await listB.json()) as { tasks: TaskRecord[] };
    assert.equal(listBData.tasks.length, 0);

    // 3. User B cannot update or delete User A's task
    const patchByB = await fetch(`${baseUrl}/api/tasks/${task.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Cookie: userBCookie },
      body: JSON.stringify({ status: "completed" }),
    });
    assert.equal(patchByB.status, 404);

    const deleteByB = await fetch(`${baseUrl}/api/tasks/${task.id}`, {
      method: "DELETE",
      headers: { Cookie: userBCookie },
    });
    assert.equal(deleteByB.status, 404);

    // 4. User A updates the task
    const patchByA = await fetch(`${baseUrl}/api/tasks/${task.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Cookie: userACookie },
      body: JSON.stringify({ status: "in_progress" }),
    });
    assert.equal(patchByA.status, 200);
    const updatedData = (await patchByA.json()) as { task: TaskRecord };
    assert.equal(updatedData.task.status, "in_progress");

    // 5. User A deletes the task
    const deleteByA = await fetch(`${baseUrl}/api/tasks/${task.id}`, {
      method: "DELETE",
      headers: { Cookie: userACookie },
    });
    assert.equal(deleteByA.status, 204);

    const deleteAgain = await fetch(`${baseUrl}/api/tasks/${task.id}`, {
      method: "DELETE",
      headers: { Cookie: userACookie },
    });
    assert.equal(deleteAgain.status, 404);
  });

  test("validates task payloads, status query filters, and UUID params", async () => {
    const blankTitle = await fetch(`${baseUrl}/api/tasks`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: userACookie },
      body: JSON.stringify({ title: "   " }),
    });
    assert.equal(blankTitle.status, 400);

    const invalidDueDate = await fetch(`${baseUrl}/api/tasks`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: userACookie },
      body: JSON.stringify({ title: "Valid", dueDate: "2026-02-30" }),
    });
    assert.equal(invalidDueDate.status, 400);

    const badStatusFilter = await fetch(`${baseUrl}/api/tasks?status=archived`, {
      headers: { Cookie: userACookie },
    });
    assert.equal(badStatusFilter.status, 400);

    const badIdPatch = await fetch(`${baseUrl}/api/tasks/not-a-uuid`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Cookie: userACookie },
      body: JSON.stringify({ status: "completed" }),
    });
    assert.equal(badIdPatch.status, 400);

    const emptyPatch = await fetch(`${baseUrl}/api/tasks/${randomUUID()}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Cookie: userACookie },
      body: JSON.stringify({}),
    });
    assert.equal(emptyPatch.status, 400);
  });
});

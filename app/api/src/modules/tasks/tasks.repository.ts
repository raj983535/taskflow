import type { Pool } from "pg";
import { getPool } from "../../db/pool.js";
import { DatabaseNotConfiguredError } from "../auth/auth.repository.js";
import type {
  CreateTaskInput,
  TaskPriority,
  TaskRecord,
  TasksRepository,
  TaskStatus,
  UpdateTaskInput,
} from "./tasks.types.js";

interface TaskRow {
  id: string;
  user_id: string;
  title: string;
  description: string;
  status: TaskStatus;
  priority: TaskPriority;
  due_date: Date | string | null;
  created_at: Date;
  updated_at: Date;
}

function formatDueDate(value: Date | string | null): string | null {
  if (value === null) {
    return null;
  }
  if (typeof value === "string") {
    return value.slice(0, 10);
  }
  return value.toISOString().slice(0, 10);
}

function mapTaskRow(row: TaskRow): TaskRecord {
  return {
    id: row.id,
    userId: row.user_id,
    title: row.title,
    description: row.description,
    status: row.status,
    priority: row.priority,
    dueDate: formatDueDate(row.due_date),
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
  };
}

export function createPgTasksRepository(poolGetter: () => Pool | null = getPool): TasksRepository {
  function requirePool(): Pool {
    const pool = poolGetter();
    if (!pool) {
      throw new DatabaseNotConfiguredError();
    }
    return pool;
  }

  return {
    async listTasksByUser(userId: string, status?: TaskStatus): Promise<TaskRecord[]> {
      const pool = requirePool();
      if (status) {
        const result = await pool.query<TaskRow>(
          `SELECT id, user_id, title, description, status, priority, due_date, created_at, updated_at
           FROM tasks
           WHERE user_id = $1 AND status = $2
           ORDER BY created_at DESC`,
          [userId, status]
        );
        return result.rows.map(mapTaskRow);
      }

      const result = await pool.query<TaskRow>(
        `SELECT id, user_id, title, description, status, priority, due_date, created_at, updated_at
         FROM tasks
         WHERE user_id = $1
         ORDER BY created_at DESC`,
        [userId]
      );
      return result.rows.map(mapTaskRow);
    },

    async createTask(userId: string, input: CreateTaskInput): Promise<TaskRecord> {
      const pool = requirePool();
      const result = await pool.query<TaskRow>(
        `INSERT INTO tasks (user_id, title, description, status, priority, due_date)
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING id, user_id, title, description, status, priority, due_date, created_at, updated_at`,
        [userId, input.title, input.description, input.status, input.priority, input.dueDate]
      );
      return mapTaskRow(result.rows[0]);
    },

    async updateTaskForUser(
      taskId: string,
      userId: string,
      input: UpdateTaskInput
    ): Promise<TaskRecord | null> {
      const pool = requirePool();
      const setClauses: string[] = [];
      const values: unknown[] = [];
      let paramIndex = 1;

      if (input.title !== undefined) {
        setClauses.push(`title = $${paramIndex++}`);
        values.push(input.title);
      }
      if (input.description !== undefined) {
        setClauses.push(`description = $${paramIndex++}`);
        values.push(input.description);
      }
      if (input.status !== undefined) {
        setClauses.push(`status = $${paramIndex++}`);
        values.push(input.status);
      }
      if (input.priority !== undefined) {
        setClauses.push(`priority = $${paramIndex++}`);
        values.push(input.priority);
      }
      if (input.dueDate !== undefined) {
        setClauses.push(`due_date = $${paramIndex++}`);
        values.push(input.dueDate);
      }

      setClauses.push("updated_at = NOW()");
      values.push(taskId, userId);

      const result = await pool.query<TaskRow>(
        `UPDATE tasks
         SET ${setClauses.join(", ")}
         WHERE id = $${paramIndex++} AND user_id = $${paramIndex}
         RETURNING id, user_id, title, description, status, priority, due_date, created_at, updated_at`,
        values
      );
      const row = result.rows[0];
      return row ? mapTaskRow(row) : null;
    },

    async deleteTaskForUser(taskId: string, userId: string): Promise<boolean> {
      const pool = requirePool();
      const result = await pool.query<{ id: string }>(
        `DELETE FROM tasks
         WHERE id = $1 AND user_id = $2
         RETURNING id`,
        [taskId, userId]
      );
      return (result.rowCount ?? 0) > 0;
    },
  };
}

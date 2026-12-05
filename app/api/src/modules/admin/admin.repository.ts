import type { Pool } from "pg";
import { getPool } from "../../db/pool.js";
import { DatabaseNotConfiguredError } from "../auth/auth.repository.js";
import type { UserRole } from "../auth/auth.types.js";
import type { AdminOverviewResponse, AdminRepository } from "./admin.types.js";

interface StatsRow {
  total_users: string;
  total_tasks: string;
  todo_tasks: string;
  in_progress_tasks: string;
  completed_tasks: string;
}

interface AdminUserRow {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  created_at: Date;
  task_count: string;
}

export function createPgAdminRepository(poolGetter: () => Pool | null = getPool): AdminRepository {
  function requirePool(): Pool {
    const pool = poolGetter();
    if (!pool) {
      throw new DatabaseNotConfiguredError();
    }
    return pool;
  }

  return {
    async getOverview(): Promise<AdminOverviewResponse> {
      const pool = requirePool();

      const [statsResult, usersResult] = await Promise.all([
        pool.query<StatsRow>(`
          SELECT
            (SELECT COUNT(*) FROM users) AS total_users,
            (SELECT COUNT(*) FROM tasks) AS total_tasks,
            (SELECT COUNT(*) FROM tasks WHERE status = 'todo') AS todo_tasks,
            (SELECT COUNT(*) FROM tasks WHERE status = 'in_progress') AS in_progress_tasks,
            (SELECT COUNT(*) FROM tasks WHERE status = 'completed') AS completed_tasks
        `),
        pool.query<AdminUserRow>(`
          SELECT
            u.id,
            u.email,
            u.name,
            u.role,
            u.created_at,
            COUNT(t.id) AS task_count
          FROM users u
          LEFT JOIN tasks t ON t.user_id = u.id
          GROUP BY u.id
          ORDER BY u.created_at DESC
        `),
      ]);

      const statsRow = statsResult.rows[0];
      return {
        stats: {
          totalUsers: Number(statsRow?.total_users ?? 0),
          totalTasks: Number(statsRow?.total_tasks ?? 0),
          todoTasks: Number(statsRow?.todo_tasks ?? 0),
          inProgressTasks: Number(statsRow?.in_progress_tasks ?? 0),
          completedTasks: Number(statsRow?.completed_tasks ?? 0),
        },
        users: usersResult.rows.map((row) => ({
          id: row.id,
          email: row.email,
          name: row.name,
          role: row.role,
          createdAt: row.created_at.toISOString(),
          taskCount: Number(row.task_count),
        })),
      };
    },
  };
}

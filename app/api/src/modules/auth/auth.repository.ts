import type { Pool } from "pg";
import { getPool } from "../../db/pool.js";
import type {
  AuthRepository,
  PublicUser,
  SessionUserResult,
  StoredUser,
  UserRole,
} from "./auth.types.js";

export class DatabaseNotConfiguredError extends Error {
  constructor() {
    super("Database connection is not configured.");
    this.name = "DatabaseNotConfiguredError";
  }
}

interface UserRow {
  id: string;
  email: string;
  password_hash: string;
  name: string;
  role: UserRole;
  created_at: Date;
}

interface SessionUserRow {
  session_id: string;
  id: string;
  email: string;
  name: string;
  role: UserRole;
  created_at: Date;
}

function mapPublicUser(
  row: Pick<UserRow, "id" | "email" | "name" | "role" | "created_at">
): PublicUser {
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    role: row.role,
    createdAt: row.created_at.toISOString(),
  };
}

export function createPgAuthRepository(poolGetter: () => Pool | null = getPool): AuthRepository {
  function requirePool(): Pool {
    const pool = poolGetter();
    if (!pool) {
      throw new DatabaseNotConfiguredError();
    }
    return pool;
  }

  return {
    async findUserByEmail(email: string): Promise<StoredUser | null> {
      const pool = requirePool();
      const result = await pool.query<UserRow>(
        `SELECT id, email, password_hash, name, role, created_at
         FROM users
         WHERE email = $1
         LIMIT 1`,
        [email]
      );
      const row = result.rows[0];
      if (!row) {
        return null;
      }
      return {
        ...mapPublicUser(row),
        passwordHash: row.password_hash,
      };
    },

    async createUser(input): Promise<PublicUser> {
      const pool = requirePool();
      const result = await pool.query<Omit<UserRow, "password_hash">>(
        `INSERT INTO users (email, password_hash, name, role)
         VALUES ($1, $2, $3, $4)
         RETURNING id, email, name, role, created_at`,
        [input.email, input.passwordHash, input.name, input.role]
      );
      return mapPublicUser(result.rows[0]);
    },

    async createSession(input): Promise<string> {
      const pool = requirePool();
      const result = await pool.query<{ id: string }>(
        `INSERT INTO sessions (user_id, token_hash, expires_at)
         VALUES ($1, $2, $3)
         RETURNING id`,
        [input.userId, input.tokenHash, input.expiresAt]
      );
      return result.rows[0].id;
    },

    async findActiveSessionUser(tokenHash: string): Promise<SessionUserResult | null> {
      const pool = requirePool();
      const result = await pool.query<SessionUserRow>(
        `SELECT s.id AS session_id, u.id, u.email, u.name, u.role, u.created_at
         FROM sessions s
         INNER JOIN users u ON u.id = s.user_id
         WHERE s.token_hash = $1 AND s.expires_at > NOW()
         LIMIT 1`,
        [tokenHash]
      );
      const row = result.rows[0];
      if (!row) {
        return null;
      }
      return {
        sessionId: row.session_id,
        user: mapPublicUser(row),
      };
    },

    async deleteSessionByTokenHash(tokenHash: string): Promise<void> {
      const pool = requirePool();
      await pool.query(`DELETE FROM sessions WHERE token_hash = $1`, [tokenHash]);
    },

    async updateUserName(userId: string, name: string): Promise<PublicUser | null> {
      const pool = requirePool();
      const result = await pool.query<Omit<UserRow, "password_hash">>(
        `UPDATE users
         SET name = $1, updated_at = NOW()
         WHERE id = $2
         RETURNING id, email, name, role, created_at`,
        [name, userId]
      );
      const row = result.rows[0];
      return row ? mapPublicUser(row) : null;
    },
  };
}

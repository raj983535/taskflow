import type { Request } from "express";

export type UserRole = "user" | "admin";

export const DESIGNATED_ADMIN_EMAIL = "sahilrajppm2022@gmail.com";

export interface PublicUser {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  createdAt: string;
}

export interface StoredUser extends PublicUser {
  passwordHash: string;
}

export interface SessionUserResult {
  sessionId: string;
  user: PublicUser;
}

export interface AuthenticatedRequest extends Request {
  user?: PublicUser;
  sessionId?: string;
}

export interface AuthRepository {
  findUserByEmail(email: string): Promise<StoredUser | null>;
  createUser(input: {
    email: string;
    passwordHash: string;
    name: string;
    role: UserRole;
  }): Promise<PublicUser>;
  createSession(input: { userId: string; tokenHash: string; expiresAt: Date }): Promise<string>;
  findActiveSessionUser(tokenHash: string): Promise<SessionUserResult | null>;
  deleteSessionByTokenHash(tokenHash: string): Promise<void>;
  updateUserName(userId: string, name: string): Promise<PublicUser | null>;
}

import type { Response, NextFunction, RequestHandler } from "express";
import { hashSessionToken } from "./auth.crypto.js";
import type { AuthRepository, AuthenticatedRequest } from "./auth.types.js";

export const SESSION_COOKIE_NAME = "taskflow_session";

/**
 * Middleware that verifies the caller's HttpOnly session cookie against active sessions.
 * Populates `req.user` and `req.sessionId`, or responds with HTTP 401.
 */
export function createRequireAuth(authRepo: AuthRepository): RequestHandler {
  return async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const rawToken = req.cookies?.[SESSION_COOKIE_NAME];
      if (typeof rawToken !== "string" || rawToken.length === 0) {
        res.status(401).json({ message: "Authentication required." });
        return;
      }

      const tokenHash = hashSessionToken(rawToken);
      const session = await authRepo.findActiveSessionUser(tokenHash);
      if (!session) {
        res.status(401).json({ message: "Authentication required." });
        return;
      }

      req.user = session.user;
      req.sessionId = session.sessionId;
      next();
    } catch (err) {
      next(err);
    }
  };
}

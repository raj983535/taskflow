import { Router, Request, Response, NextFunction, CookieOptions } from "express";
import { z } from "zod";
import { config } from "../../config/config.js";
import { formatZodError } from "../../shared/validation.js";
import {
  generateSessionToken,
  hashPassword,
  hashSessionToken,
  verifyPassword,
} from "./auth.crypto.js";
import { createRequireAuth, SESSION_COOKIE_NAME } from "./auth.middleware.js";
import { createPgAuthRepository } from "./auth.repository.js";
import {
  DESIGNATED_ADMIN_EMAIL,
  type AuthRepository,
  type AuthenticatedRequest,
  type UserRole,
} from "./auth.types.js";

const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

const registerSchema = z.object({
  email: z
    .string({ required_error: "Email is required." })
    .trim()
    .toLowerCase()
    .email("Please provide a valid email address.")
    .max(255, "Email must be 255 characters or fewer."),
  password: z
    .string({ required_error: "Password is required." })
    .min(8, "Password must be at least 8 characters long.")
    .max(128, "Password must be 128 characters or fewer."),
  name: z
    .string()
    .trim()
    .max(120, "Name must be 120 characters or fewer.")
    .optional()
    .default(""),
});

const loginSchema = z.object({
  email: z
    .string({ required_error: "Email is required." })
    .trim()
    .toLowerCase()
    .email("Please provide a valid email address."),
  password: z
    .string({ required_error: "Password is required." })
    .min(1, "Password is required."),
});

const updateProfileSchema = z.object({
  name: z
    .string({ required_error: "Name is required." })
    .trim()
    .max(120, "Name must be 120 characters or fewer."),
});

function getSessionCookieOptions(): CookieOptions {
  return {
    httpOnly: true,
    sameSite: "lax",
    secure: config.COOKIE_SECURE ?? config.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_TTL_MS,
  };
}

export function createAuthRouter(
  authRepo: AuthRepository = createPgAuthRepository()
): Router {
  const router = Router();
  const requireAuth = createRequireAuth(authRepo);

  router.post("/register", async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = registerSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json(formatZodError(parsed.error, "Please correct the registration details."));
        return;
      }

      const { email, password, name } = parsed.data;
      const existing = await authRepo.findUserByEmail(email);
      if (existing) {
        res.status(409).json({ message: "An account with this email already exists." });
        return;
      }

      const passwordHash = await hashPassword(password);
      const role: UserRole = email === DESIGNATED_ADMIN_EMAIL ? "admin" : "user";
      const user = await authRepo.createUser({ email, passwordHash, name, role });

      const rawToken = generateSessionToken();
      const tokenHash = hashSessionToken(rawToken);
      const expiresAt = new Date(Date.now() + SESSION_TTL_MS);
      await authRepo.createSession({ userId: user.id, tokenHash, expiresAt });

      res.cookie(SESSION_COOKIE_NAME, rawToken, getSessionCookieOptions());
      res.status(201).json({ user });
    } catch (err) {
      next(err);
    }
  });

  router.post("/login", async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = loginSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json(formatZodError(parsed.error, "Please correct the login details."));
        return;
      }

      const { email, password } = parsed.data;
      const storedUser = await authRepo.findUserByEmail(email);
      if (!storedUser) {
        res.status(401).json({ message: "Invalid email or password." });
        return;
      }

      const passwordMatches = await verifyPassword(password, storedUser.passwordHash);
      if (!passwordMatches) {
        res.status(401).json({ message: "Invalid email or password." });
        return;
      }

      const rawToken = generateSessionToken();
      const tokenHash = hashSessionToken(rawToken);
      const expiresAt = new Date(Date.now() + SESSION_TTL_MS);
      await authRepo.createSession({ userId: storedUser.id, tokenHash, expiresAt });

      const { passwordHash: _omitted, ...publicUser } = storedUser;
      res.cookie(SESSION_COOKIE_NAME, rawToken, getSessionCookieOptions());
      res.status(200).json({ user: publicUser });
    } catch (err) {
      next(err);
    }
  });

  router.post("/logout", async (req: Request, res: Response, next: NextFunction) => {
    try {
      const rawToken = req.cookies?.[SESSION_COOKIE_NAME];
      if (typeof rawToken === "string" && rawToken.length > 0) {
        const tokenHash = hashSessionToken(rawToken);
        await authRepo.deleteSessionByTokenHash(tokenHash);
      }

      res.clearCookie(SESSION_COOKIE_NAME, {
        httpOnly: true,
        sameSite: "lax",
        secure: config.COOKIE_SECURE ?? config.NODE_ENV === "production",
        path: "/",
      });
      res.status(204).send();
    } catch (err) {
      next(err);
    }
  });

  router.get("/me", requireAuth, (req: AuthenticatedRequest, res: Response) => {
    res.status(200).json({ user: req.user });
  });

  router.patch("/me", requireAuth, async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const parsed = updateProfileSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json(formatZodError(parsed.error, "Please correct your profile details."));
        return;
      }

      const updatedUser = await authRepo.updateUserName(req.user!.id, parsed.data.name);
      if (!updatedUser) {
        res.status(404).json({ message: "User not found." });
        return;
      }

      res.status(200).json({ user: updatedUser });
    } catch (err) {
      next(err);
    }
  });

  return router;
}

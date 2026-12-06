import express, { Request, Response, NextFunction, Express } from "express";
import cors from "cors";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import { config } from "./config/config.js";
import { healthRouter } from "./modules/health/health.routes.js";
import { createAuthRouter } from "./modules/auth/auth.routes.js";
import { createPgAuthRepository, DatabaseNotConfiguredError } from "./modules/auth/auth.repository.js";
import type { AuthRepository } from "./modules/auth/auth.types.js";
import { createTasksRouter } from "./modules/tasks/tasks.routes.js";
import { createPgTasksRepository } from "./modules/tasks/tasks.repository.js";
import type { TasksRepository } from "./modules/tasks/tasks.types.js";
import { createAdminRouter } from "./modules/admin/admin.routes.js";
import { createPgAdminRepository } from "./modules/admin/admin.repository.js";
import type { AdminRepository } from "./modules/admin/admin.types.js";
import { requestContextMiddleware, type RequestWithId } from "./middleware/requestContext.js";
import { createRateLimiter } from "./middleware/rateLimit.js";
import { logger } from "./shared/logger.js";

export interface AppDependencies {
  authRepo?: AuthRepository;
  tasksRepo?: TasksRepository;
  adminRepo?: AdminRepository;
  authRateLimitMax?: number;
}

/**
 * Builds the configured Express application with security middleware and modular routes.
 */
export function createApp(deps: AppDependencies = {}): Express {
  const application = express();
  const authRepo = deps.authRepo ?? createPgAuthRepository();
  const tasksRepo = deps.tasksRepo ?? createPgTasksRepository();
  const adminRepo = deps.adminRepo ?? createPgAdminRepository();
  const authLimiter = createRateLimiter({
    windowMs: 15 * 60 * 1000,
    maxRequests: deps.authRateLimitMax ?? 40,
    message: "Too many authentication attempts. Please wait a few minutes and try again.",
  });

  // Security baseline: disable X-Powered-By and apply Helmet headers
  application.disable("x-powered-by");
  application.use(helmet());
  application.use(requestContextMiddleware);

  // Cross-Origin Resource Sharing: strictly restricted to validated frontend origin
  application.use(
    cors({
      origin: config.FRONTEND_ORIGIN,
      credentials: true,
    })
  );

  // Body parsing with safe size limit
  application.use(express.json({ limit: "1mb" }));

  // Cookie parser for HttpOnly session authentication
  application.use(cookieParser());

  // Mount Health Check Probes
  application.use("/health", healthRouter);

  // Mount Stage 3/4 Auth, Task, and Admin API routes (with brute-force rate limit on login/register)
  application.use("/api/auth/login", authLimiter);
  application.use("/api/auth/register", authLimiter);
  application.use("/api/auth", createAuthRouter(authRepo));
  application.use("/api/tasks", createTasksRouter(tasksRepo, authRepo));
  application.use("/api/admin", createAdminRouter(adminRepo, authRepo));

  // Root informational endpoint describing available API endpoints
  application.get("/", (_req: Request, res: Response) => {
    res.status(200).json({
      name: "TaskFlow API",
      status: "online",
      endpoints: {
        healthLive: "/health/live",
        healthReady: "/health/ready",
        auth: "/api/auth",
        tasks: "/api/tasks",
      },
    });
  });

  // 404 Catch-all Handler for unknown routes
  application.use((_req: Request, res: Response) => {
    res.status(404).json({ message: "Route not found." });
  });

  // Centralized Error Handling Middleware
  application.use((err: Error, req: RequestWithId, res: Response, _next: NextFunction) => {
    if (err instanceof DatabaseNotConfiguredError) {
      res.status(503).json({ message: "Database service is not configured." });
      return;
    }
    logger.error("Unhandled API error", {
      requestId: req.requestId,
      errorMessage: err.message,
    });
    res.status(500).json({
      message: config.NODE_ENV === "production" ? "Internal server error" : err.message,
    });
  });

  return application;
}

export const app = createApp();

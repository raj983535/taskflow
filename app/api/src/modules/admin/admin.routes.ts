import { Router, Response, NextFunction } from "express";
import { createRequireAdmin, createRequireAuth } from "../auth/auth.middleware.js";
import { createPgAuthRepository } from "../auth/auth.repository.js";
import type { AuthRepository, AuthenticatedRequest } from "../auth/auth.types.js";
import { createPgAdminRepository } from "./admin.repository.js";
import type { AdminRepository } from "./admin.types.js";

export function createAdminRouter(
  adminRepo: AdminRepository = createPgAdminRepository(),
  authRepo: AuthRepository = createPgAuthRepository()
): Router {
  const router = Router();
  const requireAuth = createRequireAuth(authRepo);
  const requireAdmin = createRequireAdmin();

  router.use(requireAuth, requireAdmin);

  router.get("/overview", async (_req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const overview = await adminRepo.getOverview();
      res.status(200).json(overview);
    } catch (err) {
      next(err);
    }
  });

  return router;
}

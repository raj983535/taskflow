import { Router, Response, NextFunction } from "express";
import { z } from "zod";
import { formatZodError, uuidSchema } from "../../shared/validation.js";
import { createRequireAuth } from "../auth/auth.middleware.js";
import { createPgAuthRepository } from "../auth/auth.repository.js";
import type { AuthRepository, AuthenticatedRequest } from "../auth/auth.types.js";
import { createPgTasksRepository } from "./tasks.repository.js";
import type { TasksRepository } from "./tasks.types.js";

const taskStatusSchema = z.enum(["todo", "in_progress", "completed"]);
const taskPrioritySchema = z.enum(["low", "medium", "high"]);

const dueDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Due date must use YYYY-MM-DD format.")
  .refine((val) => {
    const parsed = new Date(`${val}T00:00:00Z`);
    return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === val;
  }, "Due date must be a valid calendar date.");

const createTaskSchema = z.object({
  title: z
    .string({ required_error: "Title is required." })
    .trim()
    .min(1, "Title is required.")
    .max(200, "Title must be 200 characters or fewer."),
  description: z
    .string()
    .trim()
    .max(5000, "Description must be 5000 characters or fewer.")
    .optional()
    .default(""),
  status: taskStatusSchema.optional().default("todo"),
  priority: taskPrioritySchema.optional().default("medium"),
  dueDate: dueDateSchema.nullable().optional().default(null),
});

const updateTaskSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(1, "Title cannot be empty.")
      .max(200, "Title must be 200 characters or fewer.")
      .optional(),
    description: z
      .string()
      .trim()
      .max(5000, "Description must be 5000 characters or fewer.")
      .optional(),
    status: taskStatusSchema.optional(),
    priority: taskPrioritySchema.optional(),
    dueDate: dueDateSchema.nullable().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "Provide at least one field to update.",
  });

export function createTasksRouter(
  tasksRepo: TasksRepository = createPgTasksRepository(),
  authRepo: AuthRepository = createPgAuthRepository()
): Router {
  const router = Router();
  const requireAuth = createRequireAuth(authRepo);

  router.use(requireAuth);

  router.get("/", async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const rawStatus = req.query.status;
      let statusFilter: z.infer<typeof taskStatusSchema> | undefined;

      if (rawStatus !== undefined) {
        const parsedStatus = taskStatusSchema.safeParse(rawStatus);
        if (!parsedStatus.success) {
          res.status(400).json(formatZodError(parsedStatus.error, "Invalid task status filter."));
          return;
        }
        statusFilter = parsedStatus.data;
      }

      const tasks = await tasksRepo.listTasksByUser(req.user!.id, statusFilter);
      res.status(200).json({ tasks });
    } catch (err) {
      next(err);
    }
  });

  router.post("/", async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const parsed = createTaskSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json(formatZodError(parsed.error, "Please correct the task details."));
        return;
      }

      const task = await tasksRepo.createTask(req.user!.id, parsed.data);
      res.status(201).json({ task });
    } catch (err) {
      next(err);
    }
  });

  router.patch("/:id", async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const parsedId = uuidSchema.safeParse(req.params.id);
      if (!parsedId.success) {
        res.status(400).json(formatZodError(parsedId.error, "Invalid task identifier."));
        return;
      }

      const parsedBody = updateTaskSchema.safeParse(req.body);
      if (!parsedBody.success) {
        res.status(400).json(formatZodError(parsedBody.error, "Please correct the task details."));
        return;
      }

      const updated = await tasksRepo.updateTaskForUser(
        parsedId.data,
        req.user!.id,
        parsedBody.data
      );
      if (!updated) {
        res.status(404).json({ message: "Task not found." });
        return;
      }

      res.status(200).json({ task: updated });
    } catch (err) {
      next(err);
    }
  });

  router.delete("/:id", async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const parsedId = uuidSchema.safeParse(req.params.id);
      if (!parsedId.success) {
        res.status(400).json(formatZodError(parsedId.error, "Invalid task identifier."));
        return;
      }

      const deleted = await tasksRepo.deleteTaskForUser(parsedId.data, req.user!.id);
      if (!deleted) {
        res.status(404).json({ message: "Task not found." });
        return;
      }

      res.status(204).send();
    } catch (err) {
      next(err);
    }
  });

  return router;
}

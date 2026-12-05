export type TaskStatus = "todo" | "in_progress" | "completed";
export type TaskPriority = "low" | "medium" | "high";
export type UserRole = "user" | "admin";

export interface User {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  createdAt: string;
}

export interface TaskRecord {
  id: string;
  userId: string;
  title: string;
  description: string;
  status: TaskStatus;
  priority: TaskPriority;
  dueDate: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateTaskPayload {
  title: string;
  description?: string;
  status?: TaskStatus;
  priority?: TaskPriority;
  dueDate?: string | null;
}

export interface UpdateTaskPayload {
  title?: string;
  description?: string;
  status?: TaskStatus;
  priority?: TaskPriority;
  dueDate?: string | null;
}

export interface ValidationDetail {
  field: string;
  message: string;
}

export interface ApiErrorPayload {
  message: string;
  details?: ValidationDetail[];
}

export interface HealthReadyResponse {
  status: string;
  stage?: string;
  database?: string;
  latencyMs?: number;
  timestamp: string;
}

export interface AdminUserSummary {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  createdAt: string;
  taskCount: number;
}

export interface AdminOverviewStats {
  totalUsers: number;
  totalTasks: number;
  todoTasks: number;
  inProgressTasks: number;
  completedTasks: number;
}

export interface AdminOverviewResponse {
  stats: AdminOverviewStats;
  users: AdminUserSummary[];
}

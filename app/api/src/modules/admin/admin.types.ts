import type { UserRole } from "../auth/auth.types.js";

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

export interface AdminRepository {
  getOverview(): Promise<AdminOverviewResponse>;
}

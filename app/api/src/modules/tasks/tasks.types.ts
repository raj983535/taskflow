export type TaskStatus = "todo" | "in_progress" | "completed";
export type TaskPriority = "low" | "medium" | "high";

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

export interface CreateTaskInput {
  title: string;
  description: string;
  status: TaskStatus;
  priority: TaskPriority;
  dueDate: string | null;
}

export interface UpdateTaskInput {
  title?: string;
  description?: string;
  status?: TaskStatus;
  priority?: TaskPriority;
  dueDate?: string | null;
}

export interface TasksRepository {
  listTasksByUser(userId: string, status?: TaskStatus): Promise<TaskRecord[]>;
  createTask(userId: string, input: CreateTaskInput): Promise<TaskRecord>;
  updateTaskForUser(
    taskId: string,
    userId: string,
    input: UpdateTaskInput
  ): Promise<TaskRecord | null>;
  deleteTaskForUser(taskId: string, userId: string): Promise<boolean>;
}

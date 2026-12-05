import type {
  AdminOverviewResponse,
  ApiErrorPayload,
  CreateTaskPayload,
  HealthReadyResponse,
  TaskRecord,
  TaskStatus,
  UpdateTaskPayload,
  User,
  ValidationDetail,
} from "../types/api";

export class ApiClientError extends Error {
  readonly status: number;
  readonly details: ValidationDetail[];

  constructor(status: number, message: string, details: ValidationDetail[] = []) {
    super(message);
    this.name = "ApiClientError";
    this.status = status;
    this.details = details;
  }
}

async function request<T>(url: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const response = await fetch(url, {
    ...init,
    headers,
    credentials: "include",
  });

  if (response.status === 204) {
    return undefined as T;
  }

  const contentType = response.headers.get("content-type") ?? "";
  const isJson = contentType.includes("application/json");
  const payload = isJson ? ((await response.json()) as unknown) : null;

  if (!response.ok) {
    const errObj =
      payload && typeof payload === "object" ? (payload as Partial<ApiErrorPayload>) : {};
    throw new ApiClientError(
      response.status,
      typeof errObj.message === "string"
        ? errObj.message
        : `Request failed with HTTP ${response.status}`,
      Array.isArray(errObj.details) ? errObj.details : []
    );
  }

  return payload as T;
}

export const authApi = {
  me(signal?: AbortSignal) {
    return request<{ user: User }>("/api/auth/me", { signal });
  },
  login(email: string, password: string) {
    return request<{ user: User }>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    });
  },
  register(email: string, password: string, name: string) {
    return request<{ user: User }>("/api/auth/register", {
      method: "POST",
      body: JSON.stringify({ email, password, name }),
    });
  },
  updateProfile(name: string) {
    return request<{ user: User }>("/api/auth/me", {
      method: "PATCH",
      body: JSON.stringify({ name }),
    });
  },
  logout() {
    return request<void>("/api/auth/logout", { method: "POST" });
  },
};

export const tasksApi = {
  list(status?: TaskStatus, signal?: AbortSignal) {
    const query = status ? `?status=${encodeURIComponent(status)}` : "";
    return request<{ tasks: TaskRecord[] }>(`/api/tasks${query}`, { signal });
  },
  create(input: CreateTaskPayload) {
    return request<{ task: TaskRecord }>("/api/tasks", {
      method: "POST",
      body: JSON.stringify(input),
    });
  },
  update(id: string, input: UpdateTaskPayload) {
    return request<{ task: TaskRecord }>(`/api/tasks/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: JSON.stringify(input),
    });
  },
  remove(id: string) {
    return request<void>(`/api/tasks/${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
  },
};

export const healthApi = {
  async ready(signal?: AbortSignal): Promise<{ ok: boolean; data: HealthReadyResponse | null }> {
    const res = await fetch("/health/ready", { signal, credentials: "include" });
    const data = (await res.json()) as HealthReadyResponse;
    return { ok: res.ok, data };
  },
};

export const adminApi = {
  overview(signal?: AbortSignal) {
    return request<AdminOverviewResponse>("/api/admin/overview", { signal });
  },
};

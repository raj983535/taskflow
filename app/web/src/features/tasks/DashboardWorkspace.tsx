import { useCallback, useEffect, useMemo, useState } from "react";
import { ApiClientError, adminApi, tasksApi } from "../../services/apiClient";
import type {
  AdminOverviewResponse,
  CreateTaskPayload,
  TaskPriority,
  TaskRecord,
  TaskStatus,
  UpdateTaskPayload,
  User,
} from "../../types/api";
import { Reveal } from "../../components/Reveal";
import {
  BrandMarkIcon,
  CalendarIcon,
  DashboardIcon,
  EditIcon,
  KanbanIcon,
  LogoutIcon,
  PlusIcon,
  PriorityIcon,
  SearchIcon,
  ShieldIcon,
  TrashIcon,
} from "../../components/Icons";
import { ProfileModal } from "../auth/ProfileModal";
import { TaskModal } from "./TaskModal";

interface DashboardWorkspaceProps {
  user: User;
  onUserUpdated: (user: User) => void;
  onLogout: () => Promise<void>;
}

type SidebarView = "overview" | "board" | "priority" | "admin";
type StatusFilter = "all" | TaskStatus;

const COLUMNS: Array<{ status: TaskStatus; label: string; accentClass: string }> = [
  { status: "todo", label: "To Do", accentClass: "col-dot--todo" },
  { status: "in_progress", label: "In Progress", accentClass: "col-dot--progress" },
  { status: "completed", label: "Completed", accentClass: "col-dot--done" },
];

const PRIORITY_LABELS: Record<TaskPriority, string> = {
  low: "Low",
  medium: "Medium",
  high: "High",
};

export function DashboardWorkspace({
  user,
  onUserUpdated,
  onLogout,
}: DashboardWorkspaceProps) {
  const [tasks, setTasks] = useState<TaskRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [sidebarView, setSidebarView] = useState<SidebarView>("overview");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [searchQuery, setSearchQuery] = useState("");

  const [modalOpen, setModalOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<TaskRecord | null>(null);
  const [defaultModalStatus, setDefaultModalStatus] = useState<TaskStatus>("todo");
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [busyTaskId, setBusyTaskId] = useState<string | null>(null);
  const [adminData, setAdminData] = useState<AdminOverviewResponse | null>(null);
  const [adminLoading, setAdminLoading] = useState(false);
  const [adminError, setAdminError] = useState<string | null>(null);

  const loadTasks = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    setError(null);
    try {
      const { tasks: fetched } = await tasksApi.list(undefined, signal);
      setTasks(fetched);
    } catch (err) {
      if (signal?.aborted) {
        return;
      }
      setError(err instanceof ApiClientError ? err.message : "Failed to load tasks.");
    } finally {
      if (!signal?.aborted) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    loadTasks(controller.signal);
    return () => controller.abort();
  }, [loadTasks]);

  useEffect(() => {
    if (sidebarView !== "admin" || user.role !== "admin") {
      return;
    }
    const controller = new AbortController();
    setAdminLoading(true);
    setAdminError(null);
    adminApi
      .overview(controller.signal)
      .then((res) => {
        if (!controller.signal.aborted) {
          setAdminData(res);
        }
      })
      .catch((err) => {
        if (!controller.signal.aborted) {
          setAdminError(
            err instanceof ApiClientError ? err.message : "Failed to load admin overview."
          );
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setAdminLoading(false);
        }
      });
    return () => controller.abort();
  }, [sidebarView, user.role]);

  const counts = useMemo(() => {
    let todo = 0;
    let inProgress = 0;
    let completed = 0;
    let highPriority = 0;
    for (const t of tasks) {
      if (t.status === "todo") todo += 1;
      if (t.status === "in_progress") inProgress += 1;
      if (t.status === "completed") completed += 1;
      if (t.priority === "high" && t.status !== "completed") highPriority += 1;
    }
    const total = tasks.length;
    const completionPct = total > 0 ? Math.round((completed / total) * 100) : 0;
    return { total, todo, inProgress, completed, highPriority, completionPct };
  }, [tasks]);

  const watchlistTasks = useMemo(() => {
    return tasks
      .filter((t) => t.status !== "completed")
      .sort((a, b) => {
        const rank: Record<TaskPriority, number> = { high: 0, medium: 1, low: 2 };
        return rank[a.priority] - rank[b.priority];
      })
      .slice(0, 4);
  }, [tasks]);

  const filteredTasks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return tasks.filter((t) => {
      if (sidebarView === "priority" && t.priority !== "high") {
        return false;
      }
      if (statusFilter !== "all" && t.status !== statusFilter) {
        return false;
      }
      if (q && !t.title.toLowerCase().includes(q) && !t.description.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [tasks, sidebarView, statusFilter, searchQuery]);

  async function handleSaveTask(payload: CreateTaskPayload | UpdateTaskPayload) {
    if (editingTask) {
      const { task: updated } = await tasksApi.update(editingTask.id, payload);
      setTasks((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
    } else {
      const { task: created } = await tasksApi.create(payload as CreateTaskPayload);
      setTasks((prev) => [created, ...prev]);
    }
  }

  async function handleQuickStatus(task: TaskRecord, nextStatus: TaskStatus) {
    setBusyTaskId(task.id);
    try {
      const { task: updated } = await tasksApi.update(task.id, { status: nextStatus });
      setTasks((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Could not update task status.");
    } finally {
      setBusyTaskId(null);
    }
  }

  async function handleDeleteTask(taskId: string) {
    setBusyTaskId(taskId);
    try {
      await tasksApi.remove(taskId);
      setTasks((prev) => prev.filter((t) => t.id !== taskId));
      setConfirmDeleteId(null);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Could not delete task.");
    } finally {
      setBusyTaskId(null);
    }
  }

  function openCreateModal(status: TaskStatus = "todo") {
    setEditingTask(null);
    setDefaultModalStatus(status);
    setModalOpen(true);
  }

  function openEditModal(task: TaskRecord) {
    setEditingTask(task);
    setModalOpen(true);
  }

  const displayName = user.name.trim() || user.email.split("@")[0];
  const avatarLetter = displayName.charAt(0).toUpperCase();

  const visibleColumns =
    statusFilter === "all"
      ? COLUMNS
      : COLUMNS.filter((col) => col.status === statusFilter);

  return (
    <div className="workspace-shell">
      <aside className="sidebar glass-panel" aria-label="Workspace navigation">
        <div className="sidebar-brand">
          <span className="brand-icon-wrap">
            <BrandMarkIcon size={20} />
          </span>
          <span className="brand-text">TaskFlow</span>
        </div>

        <nav className="sidebar-nav">
          <button
            type="button"
            className={`sidebar-link ${sidebarView === "overview" ? "sidebar-link--active" : ""}`}
            onClick={() => setSidebarView("overview")}
          >
            <DashboardIcon size={18} />
            <span>Dashboard</span>
          </button>

          <button
            type="button"
            className={`sidebar-link ${sidebarView === "board" ? "sidebar-link--active" : ""}`}
            onClick={() => setSidebarView("board")}
          >
            <KanbanIcon size={18} />
            <span>Kanban Board</span>
          </button>

          <button
            type="button"
            className={`sidebar-link ${sidebarView === "priority" ? "sidebar-link--active" : ""}`}
            onClick={() => setSidebarView("priority")}
          >
            <PriorityIcon size={18} />
            <span>High Priority</span>
          </button>

          {user.role === "admin" && (
            <button
              type="button"
              className={`sidebar-link ${sidebarView === "admin" ? "sidebar-link--active" : ""}`}
              onClick={() => setSidebarView("admin")}
            >
              <ShieldIcon size={18} />
              <span>Admin</span>
            </button>
          )}
        </nav>

        <div className="sidebar-footer">
          <button
            type="button"
            className="sidebar-health-card sidebar-profile-btn"
            onClick={() => setProfileOpen(true)}
          >
            <div className="sidebar-health-row">
              <EditIcon size={14} />
              <span className="sidebar-health-title">Edit Profile</span>
            </div>
            <span className="sidebar-health-meta">{displayName}</span>
          </button>
        </div>
      </aside>

      <div className="workspace-main">
        <header className="topbar">
          <div className="topbar-greeting">
            <h1>
              Welcome, <span className="text-lavender">{displayName}</span>
            </h1>
            <p>Here is your personal TaskFlow workspace overview</p>
          </div>

          <div className="topbar-actions">
            <button
              type="button"
              className="user-pill user-pill--btn"
              onClick={() => setProfileOpen(true)}
              title="Edit your profile"
            >
              <span className="user-avatar" aria-hidden="true">
                {avatarLetter}
              </span>
              <div className="user-pill-meta">
                <span className="user-pill-name">{displayName}</span>
                <span className="user-pill-email">{user.email}</span>
              </div>
              <EditIcon size={13} className="user-pill-edit" />
            </button>

            <button
              type="button"
              className="btn-ghost btn-logout"
              onClick={onLogout}
              title="Sign out"
            >
              <LogoutIcon size={16} />
              <span>Logout</span>
            </button>
          </div>
        </header>

        <div className="toolbar">
          <div className="pill-filter-group" role="tablist" aria-label="Filter tasks by status">
            {(
              [
                { key: "all", label: "All Tasks" },
                { key: "todo", label: "To Do" },
                { key: "in_progress", label: "In Progress" },
                { key: "completed", label: "Completed" },
              ] as const
            ).map((item) => (
              <button
                key={item.key}
                type="button"
                role="tab"
                aria-selected={statusFilter === item.key}
                className={`pill-tab ${statusFilter === item.key ? "pill-tab--active" : ""}`}
                onClick={() => setStatusFilter(item.key)}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div className="toolbar-right">
            <label className="search-pill" aria-label="Search tasks">
              <SearchIcon size={16} />
              <input
                type="search"
                placeholder="Search tasks..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </label>

            <button
              type="button"
              className="btn-primary"
              onClick={() => openCreateModal("todo")}
            >
              <PlusIcon size={16} />
              <span>New Task</span>
            </button>
          </div>
        </div>

        {error && (
          <div className="alert-banner alert-banner--error workspace-alert" role="alert">
            <span>{error}</span>
            <button type="button" className="btn-inline" onClick={() => loadTasks()}>
              Retry
            </button>
          </div>
        )}

        {sidebarView === "overview" && (
          <Reveal direction="up" className="bento-overview-grid">
            <section className="bento-metric-card glass-panel" aria-label="Task completion summary">
              <div className="bento-card-head">
                <span className="bento-card-label">Total Tasks</span>
                <span className="bento-chip">{counts.completionPct}% Done</span>
              </div>
              <div className="bento-big-number">{counts.total}</div>
              <div className="progress-track" aria-hidden="true">
                <div
                  className="progress-fill"
                  style={{ width: `${counts.completionPct}%` }}
                />
              </div>
              <p className="bento-card-foot">
                {counts.completed} completed · {counts.todo + counts.inProgress} active
              </p>
            </section>

            <section className="bento-watchlist-card glass-panel" aria-label="Priority watchlist">
              <div className="bento-card-head">
                <span className="bento-card-label">Priority Watchlist</span>
                <span className="bento-chip">{counts.highPriority} High</span>
              </div>
              {watchlistTasks.length === 0 ? (
                <p className="watchlist-empty">No active tasks yet. Create one to get started.</p>
              ) : (
                <ul className="watchlist-list">
                  {watchlistTasks.map((task) => (
                    <li key={task.id} className="watchlist-item">
                      <button
                        type="button"
                        className="watchlist-item-btn"
                        onClick={() => openEditModal(task)}
                      >
                        <span className="watchlist-title">{task.title}</span>
                        <span className={`priority-badge priority-badge--${task.priority}`}>
                          {PRIORITY_LABELS[task.priority]}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="bento-quad-card glass-panel" aria-label="Status breakdown">
              <div className="bento-card-head">
                <span className="bento-card-label">Status Breakdown</span>
                <span className="bento-chip">Summary</span>
              </div>
              <div className="quad-grid">
                <div className="quad-tile">
                  <span className="quad-value">{counts.todo}</span>
                  <span className="quad-label">To Do</span>
                </div>
                <div className="quad-tile">
                  <span className="quad-value">{counts.inProgress}</span>
                  <span className="quad-label">In Progress</span>
                </div>
                <div className="quad-tile">
                  <span className="quad-value">{counts.completed}</span>
                  <span className="quad-label">Completed</span>
                </div>
                <div className="quad-tile quad-tile--accent">
                  <span className="quad-value">{counts.highPriority}</span>
                  <span className="quad-label">High Focus</span>
                </div>
              </div>
            </section>
          </Reveal>
        )}

        {sidebarView === "admin" && user.role === "admin" ? (
          <section className="admin-panel glass-panel" aria-label="Administrator overview">
            <div className="bento-card-head">
              <div>
                <h2 className="admin-heading">Administrator Overview</h2>
                <p className="admin-subheading">
                  Account directory and workspace activity verified by the backend.
                </p>
              </div>
              <span className="bento-chip">Admin Only</span>
            </div>

            {adminError && (
              <div className="alert-banner alert-banner--error" role="alert">
                {adminError}
              </div>
            )}

            {adminLoading ? (
              <div className="skeleton-stack" aria-busy="true">
                <div className="skeleton-card" />
                <div className="skeleton-card" />
              </div>
            ) : adminData ? (
              <>
                <div className="admin-stats-grid">
                  <div className="quad-tile quad-tile--accent">
                    <span className="quad-value">{adminData.stats.totalUsers}</span>
                    <span className="quad-label">Total Users</span>
                  </div>
                  <div className="quad-tile">
                    <span className="quad-value">{adminData.stats.totalTasks}</span>
                    <span className="quad-label">Total Tasks</span>
                  </div>
                  <div className="quad-tile">
                    <span className="quad-value">{adminData.stats.inProgressTasks}</span>
                    <span className="quad-label">In Progress</span>
                  </div>
                  <div className="quad-tile">
                    <span className="quad-value">{adminData.stats.completedTasks}</span>
                    <span className="quad-label">Completed</span>
                  </div>
                </div>

                <div className="admin-users-list">
                  {adminData.users.map((u) => (
                    <div key={u.id} className="admin-user-row">
                      <div className="admin-user-info">
                        <span className="admin-user-name">
                          {u.name.trim() || u.email.split("@")[0]}
                        </span>
                        <span className="admin-user-email">{u.email}</span>
                      </div>
                      <div className="admin-user-meta">
                        <span
                          className={`priority-badge ${
                            u.role === "admin" ? "priority-badge--medium" : "priority-badge--low"
                          }`}
                        >
                          {u.role}
                        </span>
                        <span className="admin-task-count">{u.taskCount} tasks</span>
                      </div>
                    </div>
                  ))}
                </div>
              </>
            ) : null}
          </section>
        ) : (
          <section
            className={`kanban-grid ${visibleColumns.length === 1 ? "kanban-grid--single" : ""}`}
            aria-label="Kanban task board"
          >
          {visibleColumns.map((column) => {
            const colTasks = filteredTasks.filter((t) => t.status === column.status);
            return (
              <div key={column.status} className="kanban-column glass-panel">
                <div className="kanban-column-header">
                  <div className="kanban-column-title">
                    <span className={`col-dot ${column.accentClass}`} />
                    <h2>{column.label}</h2>
                    <span className="col-count">{colTasks.length}</span>
                  </div>
                  <button
                    type="button"
                    className="icon-btn icon-btn--sm"
                    aria-label={`Add task to ${column.label}`}
                    onClick={() => openCreateModal(column.status)}
                  >
                    <PlusIcon size={15} />
                  </button>
                </div>

                <div className="kanban-column-body">
                  {loading ? (
                    <div className="skeleton-stack" aria-busy="true" aria-label="Loading tasks">
                      <div className="skeleton-card" />
                      <div className="skeleton-card" />
                    </div>
                  ) : colTasks.length === 0 ? (
                    <div className="column-empty">
                      <p>No tasks in {column.label}.</p>
                      <button
                        type="button"
                        className="btn-inline"
                        onClick={() => openCreateModal(column.status)}
                      >
                        + Add task
                      </button>
                    </div>
                  ) : (
                    colTasks.map((task) => {
                      const isBusy = busyTaskId === task.id;
                      const isConfirmingDelete = confirmDeleteId === task.id;
                      return (
                        <article key={task.id} className="task-card">
                          <div className="task-card-top">
                            <span className={`priority-badge priority-badge--${task.priority}`}>
                              {PRIORITY_LABELS[task.priority]}
                            </span>
                            {task.dueDate && (
                              <span className="due-badge">
                                <CalendarIcon size={12} />
                                <span>{task.dueDate}</span>
                              </span>
                            )}
                          </div>

                          <h3 className="task-card-title">{task.title}</h3>
                          {task.description && (
                            <p className="task-card-desc">{task.description}</p>
                          )}

                          <div className="task-card-footer">
                            <div className="task-move-group">
                              {task.status !== "todo" && (
                                <button
                                  type="button"
                                  className="move-chip"
                                  disabled={isBusy}
                                  onClick={() => handleQuickStatus(task, "todo")}
                                >
                                  To Do
                                </button>
                              )}
                              {task.status !== "in_progress" && (
                                <button
                                  type="button"
                                  className="move-chip"
                                  disabled={isBusy}
                                  onClick={() => handleQuickStatus(task, "in_progress")}
                                >
                                  In Progress
                                </button>
                              )}
                              {task.status !== "completed" && (
                                <button
                                  type="button"
                                  className="move-chip move-chip--done"
                                  disabled={isBusy}
                                  onClick={() => handleQuickStatus(task, "completed")}
                                >
                                  Complete
                                </button>
                              )}
                            </div>

                            <div className="task-icon-actions">
                              <button
                                type="button"
                                className="icon-btn icon-btn--sm"
                                aria-label={`Edit ${task.title}`}
                                disabled={isBusy}
                                onClick={() => openEditModal(task)}
                              >
                                <EditIcon size={14} />
                              </button>

                              {isConfirmingDelete ? (
                                <button
                                  type="button"
                                  className="btn-danger-chip"
                                  disabled={isBusy}
                                  onClick={() => handleDeleteTask(task.id)}
                                >
                                  Confirm
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  className="icon-btn icon-btn--sm icon-btn--danger"
                                  aria-label={`Delete ${task.title}`}
                                  disabled={isBusy}
                                  onClick={() => setConfirmDeleteId(task.id)}
                                >
                                  <TrashIcon size={14} />
                                </button>
                              )}
                            </div>
                          </div>
                        </article>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}
        </section>
        )}
      </div>

      <TaskModal
        open={modalOpen}
        editingTask={editingTask}
        defaultStatus={defaultModalStatus}
        onClose={() => setModalOpen(false)}
        onSubmit={handleSaveTask}
      />

      <ProfileModal
        open={profileOpen}
        user={user}
        onClose={() => setProfileOpen(false)}
        onUpdated={onUserUpdated}
      />
    </div>
  );
}

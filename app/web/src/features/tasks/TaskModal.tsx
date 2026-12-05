import { useEffect, useState, FormEvent } from "react";
import { ApiClientError } from "../../services/apiClient";
import type {
  CreateTaskPayload,
  TaskPriority,
  TaskRecord,
  TaskStatus,
  UpdateTaskPayload,
} from "../../types/api";
import { CloseIcon } from "../../components/Icons";

interface TaskModalProps {
  open: boolean;
  editingTask: TaskRecord | null;
  defaultStatus?: TaskStatus;
  onClose: () => void;
  onSubmit: (payload: CreateTaskPayload | UpdateTaskPayload) => Promise<void>;
}

export function TaskModal({
  open,
  editingTask,
  defaultStatus = "todo",
  onClose,
  onSubmit,
}: TaskModalProps) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [status, setStatus] = useState<TaskStatus>(defaultStatus);
  const [priority, setPriority] = useState<TaskPriority>("medium");
  const [dueDate, setDueDate] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!open) {
      return;
    }
    if (editingTask) {
      setTitle(editingTask.title);
      setDescription(editingTask.description);
      setStatus(editingTask.status);
      setPriority(editingTask.priority);
      setDueDate(editingTask.dueDate ?? "");
    } else {
      setTitle("");
      setDescription("");
      setStatus(defaultStatus);
      setPriority("medium");
      setDueDate("");
    }
    setErrorMessage(null);
    setFieldErrors({});
  }, [open, editingTask, defaultStatus]);

  useEffect(() => {
    if (!open) {
      return;
    }
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        onClose();
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, onClose]);

  if (!open) {
    return null;
  }

  async function handleFormSubmit(e: FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setErrorMessage(null);
    setFieldErrors({});

    try {
      await onSubmit({
        title,
        description,
        status,
        priority,
        dueDate: dueDate.trim() === "" ? null : dueDate,
      });
      onClose();
    } catch (err) {
      if (err instanceof ApiClientError) {
        setErrorMessage(err.message);
        const mapped: Record<string, string> = {};
        for (const detail of err.details) {
          if (!mapped[detail.field]) {
            mapped[detail.field] = detail.message;
          }
        }
        setFieldErrors(mapped);
      } else {
        setErrorMessage("Could not save task. Please try again.");
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="modal-backdrop"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        className="modal-card glass-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="task-modal-title"
      >
        <div className="modal-header">
          <div>
            <h2 id="task-modal-title">{editingTask ? "Edit Task" : "Create New Task"}</h2>
            <p className="modal-subtitle">
              {editingTask
                ? "Update task details, status, or priority."
                : "Add a task to your personal Kanban board."}
            </p>
          </div>
          <button
            type="button"
            className="icon-btn"
            aria-label="Close modal"
            onClick={onClose}
          >
            <CloseIcon size={18} />
          </button>
        </div>

        {errorMessage && (
          <div className="alert-banner alert-banner--error" role="alert">
            {errorMessage}
          </div>
        )}

        <form className="modal-form" onSubmit={handleFormSubmit} noValidate>
          <div className="form-field">
            <label htmlFor="task-title">Title</label>
            <input
              id="task-title"
              type="text"
              required
              maxLength={200}
              placeholder="e.g. Containerize API with multi-stage Dockerfile"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              autoFocus
            />
            {fieldErrors.title && <span className="field-error">{fieldErrors.title}</span>}
          </div>

          <div className="form-field">
            <label htmlFor="task-description">
              Description <span className="field-optional">(optional)</span>
            </label>
            <textarea
              id="task-description"
              rows={3}
              maxLength={5000}
              placeholder="Add context, acceptance criteria, or links..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
            {fieldErrors.description && (
              <span className="field-error">{fieldErrors.description}</span>
            )}
          </div>

          <div className="form-row-3">
            <div className="form-field">
              <label htmlFor="task-status">Status</label>
              <select
                id="task-status"
                value={status}
                onChange={(e) => setStatus(e.target.value as TaskStatus)}
              >
                <option value="todo">To Do</option>
                <option value="in_progress">In Progress</option>
                <option value="completed">Completed</option>
              </select>
            </div>

            <div className="form-field">
              <label htmlFor="task-priority">Priority</label>
              <select
                id="task-priority"
                value={priority}
                onChange={(e) => setPriority(e.target.value as TaskPriority)}
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
              </select>
            </div>

            <div className="form-field">
              <label htmlFor="task-due-date">
                Due Date <span className="field-optional">(optional)</span>
              </label>
              <input
                id="task-due-date"
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
              />
              {fieldErrors.dueDate && <span className="field-error">{fieldErrors.dueDate}</span>}
            </div>
          </div>

          <div className="modal-actions">
            <button type="button" className="btn-ghost" onClick={onClose} disabled={submitting}>
              Cancel
            </button>
            <button type="submit" className="btn-primary" disabled={submitting}>
              {submitting ? "Saving..." : editingTask ? "Save Changes" : "Create Task"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

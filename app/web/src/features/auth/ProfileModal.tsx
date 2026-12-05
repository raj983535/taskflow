import { useEffect, useState, FormEvent } from "react";
import { ApiClientError, authApi } from "../../services/apiClient";
import type { User } from "../../types/api";
import { CloseIcon } from "../../components/Icons";

interface ProfileModalProps {
  open: boolean;
  user: User;
  onClose: () => void;
  onUpdated: (user: User) => void;
}

export function ProfileModal({ open, user, onClose, onUpdated }: ProfileModalProps) {
  const [name, setName] = useState(user.name);
  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [fieldError, setFieldError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setName(user.name);
      setErrorMessage(null);
      setFieldError(null);
    }
  }, [open, user]);

  useEffect(() => {
    if (!open) return;
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, onClose]);

  if (!open) {
    return null;
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setErrorMessage(null);
    setFieldError(null);

    try {
      const { user: updated } = await authApi.updateProfile(name);
      onUpdated(updated);
      onClose();
    } catch (err) {
      if (err instanceof ApiClientError) {
        setErrorMessage(err.message);
        const nameErr = err.details.find((d) => d.field === "name");
        if (nameErr) setFieldError(nameErr.message);
      } else {
        setErrorMessage("Could not update profile. Please try again.");
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="modal-backdrop"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="modal-card glass-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="profile-modal-title"
      >
        <div className="modal-header">
          <div>
            <h2 id="profile-modal-title">Account Profile</h2>
            <p className="modal-subtitle">Update how your name appears in TaskFlow.</p>
          </div>
          <button
            type="button"
            className="icon-btn"
            aria-label="Close profile dialog"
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

        <form className="modal-form" onSubmit={handleSubmit} noValidate>
          <div className="form-field">
            <label htmlFor="profile-email">Email address</label>
            <input id="profile-email" type="email" value={user.email} disabled />
          </div>

          <div className="form-field">
            <label htmlFor="profile-name">Display name</label>
            <input
              id="profile-name"
              type="text"
              maxLength={120}
              placeholder="Enter your name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              autoFocus
            />
            {fieldError && <span className="field-error">{fieldError}</span>}
          </div>

          <div className="modal-actions">
            <button type="button" className="btn-ghost" onClick={onClose} disabled={saving}>
              Cancel
            </button>
            <button type="submit" className="btn-primary" disabled={saving}>
              {saving ? "Saving..." : "Save Profile"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

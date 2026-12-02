"use client";

import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import "../../styles/confirm-dialog.css";

// The app's own "Bist du sicher?" window instead of the browser's confirm().
// Rendered into <body> so no scrolling/clipping container cuts it off.
// Escape or a click on the backdrop cancels; focus starts on Abbrechen so
// an accidental Enter never deletes.
export default function ConfirmDialog({
  title,
  message,
  confirmLabel = "Löschen",
  cancelLabel = "Abbrechen",
  busy = false,
  onConfirm,
  onCancel,
}) {
  // *** VARIABLES ***
  const cancelRef = useRef(null);

  // *** FUNCTIONS/HANDLERS ***
  useEffect(() => {
    cancelRef.current?.focus();
    const handleKey = (e) => {
      if (e.key === "Escape" && !busy) onCancel();
    };
    document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
  }, [busy, onCancel]);

  return createPortal(
    <div
      className="confirm-dialog-backdrop"
      onClick={() => !busy && onCancel()}
    >
      <div
        className="confirm-dialog"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-dialog-title"
        aria-describedby="confirm-dialog-message"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 id="confirm-dialog-title" className="confirm-dialog-title">
          {title}
        </h2>
        <p id="confirm-dialog-message" className="confirm-dialog-message">
          {message}
        </p>
        <div className="confirm-dialog-actions">
          <button
            ref={cancelRef}
            type="button"
            className="secondary"
            onClick={onCancel}
            disabled={busy}
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            className="confirm-dialog-danger"
            onClick={onConfirm}
            disabled={busy}
          >
            {busy ? "Wird gelöscht…" : confirmLabel}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

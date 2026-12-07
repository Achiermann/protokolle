"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import DatePicker from "../DatePicker";

// Click-to-edit value for the Intern sheet.
//   date                 → opens the calendar (DatePicker); a day saves
//   text / number        → single line: Enter saves
//   multiline            → textarea that grows: ⌘/Ctrl+Enter saves
// Blur saves too; Escape cancels. Nothing is sent when the value is unchanged.
// suggestions: optional list offered while typing (single-line text only).
export default function EditableField({
  value,
  onSave,
  type = "text",
  multiline = false,
  placeholder = "—",
  label,
  suggestions,
  children,
}) {
  // *** VARIABLES ***
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const inputRef = useRef(null);
  // type "date": the shown value the calendar opens under.
  const anchorRef = useRef(null);
  const listId = useId();
  const asText = value === null || value === undefined ? "" : String(value);

  // *** FUNCTIONS/HANDLERS ***
  const closeDate = useCallback(() => setEditing(false), []);

  useEffect(() => {
    const el = inputRef.current;
    if (!editing || !el) return;
    el.focus();
    const end = el.value.length;
    el.setSelectionRange?.(end, end);
  }, [editing]);

  // Auto-grow the textarea to its content.
  useEffect(() => {
    const el = inputRef.current;
    if (!editing || !multiline || !el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [draft, editing, multiline]);

  const start = () => {
    setDraft(asText);
    setEditing(true);
  };

  const commit = async (next = draft) => {
    setEditing(false);
    if (next.trim() === asText.trim()) return;
    await onSave(next.trim() === "" ? null : next);
  };

  const handleKeyDown = (e) => {
    if (e.key === "Escape") {
      e.preventDefault();
      setEditing(false);
    } else if (e.key === "Enter" && (!multiline || e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      commit();
    }
  };

  // Date: the value itself opens the calendar; picking a day saves.
  if (type === "date") {
    return (
      <>
        <span
          ref={anchorRef}
          role="button"
          tabIndex={0}
          className={`booking-editable ${asText ? "" : "booking-editable-empty"} ${editing ? "is-open" : ""}`}
          title="Klicken zum Bearbeiten"
          aria-label={label ? `${label} bearbeiten` : undefined}
          aria-haspopup="dialog"
          aria-expanded={editing}
          onClick={() => setEditing((open) => !open)}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " " || e.key === "ArrowDown") {
              e.preventDefault();
              setEditing(true);
            }
          }}
        >
          {asText ? (children ?? asText) : placeholder}
        </span>
        {editing && (
          <DatePicker
            anchorRef={anchorRef}
            value={asText || undefined}
            label={label}
            onSelect={async (iso) => {
              setEditing(false);
              anchorRef.current?.focus();
              if (iso !== asText) await onSave(iso);
            }}
            onClose={closeDate}
          />
        )}
      </>
    );
  }

  if (editing) {
    const common = {
      ref: inputRef,
      className: "booking-edit-input",
      value: draft,
      "aria-label": label,
      onChange: (e) => setDraft(e.target.value),
      onBlur: () => commit(),
      onKeyDown: handleKeyDown,
    };
    if (multiline) return <textarea rows={1} {...common} />;
    const hasList = type !== "number" && suggestions?.length > 0;
    return (
      <>
        <input
          type={type === "number" ? "number" : "text"}
          min={type === "number" ? 0 : undefined}
          list={hasList ? listId : undefined}
          {...common}
        />
        {hasList && (
          <datalist id={listId}>
            {suggestions.map((s) => (
              <option key={s} value={s} />
            ))}
          </datalist>
        )}
      </>
    );
  }

  return (
    <span
      role="button"
      tabIndex={0}
      className={`booking-editable ${asText ? "" : "booking-editable-empty"}`}
      title="Klicken zum Bearbeiten"
      aria-label={label ? `${label} bearbeiten` : undefined}
      onClick={start}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          start();
        }
      }}
    >
      {asText ? (children ?? asText) : placeholder}
    </span>
  );
}

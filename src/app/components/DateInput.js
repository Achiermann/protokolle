"use client";

import { useCallback, useId, useRef, useState } from "react";
import DatePicker from "./DatePicker";

// Drop-in for <input type="date">: a read-only field showing "10.02.2027"
// that opens the DatePicker on click / Enter / Space / ↓. It stays a real
// <input>, so the form styles of its surroundings (filters, popups, the
// entry form) apply unchanged.
//   value     → ISO "YYYY-MM-DD" or ""
//   onChange  → called with the picked ISO date ("" when cleared)
//   clearable → offer "Löschen" (optional fields, filters)
//   min       → earliest pickable day (ISO)
// Any other prop (id, name, aria-label, title, className, autoFocus) goes
// to the <input>.

const formatDate = (iso) => {
  const [y, m, d] = iso.split("-");
  return `${d}.${m}.${y}`;
};

export default function DateInput({
  value,
  onChange,
  min,
  clearable = false,
  placeholder = "TT.MM.JJJJ",
  className = "",
  // Native constraint props that don't apply to a read-only field.
  required,
  ...inputProps
}) {
  const [open, setOpen] = useState(false);
  const inputRef = useRef(null);
  const pickerId = useId();

  const close = useCallback(() => setOpen(false), []);

  const pick = (iso) => {
    setOpen(false);
    onChange(iso);
    inputRef.current?.focus();
  };

  return (
    <>
      <input
        {...inputProps}
        ref={inputRef}
        type="text"
        readOnly
        role="combobox"
        size={10}
        className={`date-input ${open ? "is-open" : ""} ${className}`.trim()}
        value={value ? formatDate(value) : ""}
        placeholder={placeholder}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={pickerId}
        onClick={() => setOpen((o) => !o)}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " " || e.key === "ArrowDown") {
            e.preventDefault();
            setOpen(true);
          } else if (
            clearable &&
            (e.key === "Backspace" || e.key === "Delete") &&
            value
          ) {
            e.preventDefault();
            onChange("");
          }
        }}
      />
      {open && (
        <DatePicker
          id={pickerId}
          anchorRef={inputRef}
          value={value || undefined}
          min={min || undefined}
          label={inputProps["aria-label"] || "Datum wählen"}
          onSelect={pick}
          onClose={close}
          onClear={clearable ? () => pick("") : undefined}
        />
      )}
    </>
  );
}

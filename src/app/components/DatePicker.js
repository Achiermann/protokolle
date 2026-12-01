"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronLeft, ChevronRight } from "lucide-react";
import "../../styles/date-picker.css";

// A month calendar in a popover under `anchorRef`: click a day to pick it
// (onSelect(iso)), Escape / click outside closes (onClose). Arrow keys move
// through the days, Enter picks, Bild↑/↓ change the month.
//   min         → ISO; earlier days can't be picked (an Ende before its Start)
//   rangeStart  → ISO; with rangeEnd tints the days of a period (a project's
//   rangeEnd      Zeitraum)
//   onClear     → when given, a "Löschen" link empties the value
// Rendered into <body> so a scrolling table or popup can't clip it.
// Used directly (Booking › Auswahl › Zusage) and through DateInput /
// EditableField everywhere else.

const WEEKDAYS = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];
const MONTH_FORMAT = new Intl.DateTimeFormat("de-CH", {
  month: "long",
  year: "numeric",
});
const DAY_FORMAT = new Intl.DateTimeFormat("de-CH", {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
});

const pad = (n) => String(n).padStart(2, "0");
const toIso = (d) =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const fromIso = (iso) => {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
};
const addDays = (d, n) =>
  new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);

// 6 weeks from the Monday on/before the 1st of the month.
const monthGrid = (year, month) => {
  const first = new Date(year, month, 1);
  const start = addDays(first, -((first.getDay() + 6) % 7));
  return Array.from({ length: 42 }, (_, i) => addDays(start, i));
};

const GAP = 6;

export default function DatePicker({
  anchorRef,
  value,
  onSelect,
  onClose,
  onClear,
  min,
  rangeStart,
  rangeEnd,
  disabled = false,
  label = "Datum wählen",
  id,
}) {
  // Opens on the value, else on `min` (an Ende starts at its Start), else today.
  const initial = value
    ? fromIso(value)
    : min && min > toIso(new Date())
      ? fromIso(min)
      : new Date();
  const [focused, setFocused] = useState(initial);
  const [view, setView] = useState({
    year: initial.getFullYear(),
    month: initial.getMonth(),
  });
  const [pos, setPos] = useState(null);
  const popRef = useRef(null);
  const gridRef = useRef(null);

  const todayIso = toIso(new Date());
  const focusedIso = toIso(focused);

  // Place under the anchor (above when there's no room), kept on screen.
  useLayoutEffect(() => {
    const place = () => {
      const anchor = anchorRef.current;
      const pop = popRef.current;
      if (!anchor || !pop) return;
      const a = anchor.getBoundingClientRect();
      const w = pop.offsetWidth;
      const h = pop.offsetHeight;
      const below = a.bottom + GAP + h <= window.innerHeight;
      const top = below ? a.bottom + GAP : Math.max(GAP, a.top - GAP - h);
      const left = Math.min(Math.max(GAP, a.left), window.innerWidth - w - GAP);
      setPos({ top, left });
    };
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [anchorRef]);

  // Click outside closes.
  useEffect(() => {
    const onDown = (e) => {
      if (popRef.current?.contains(e.target)) return;
      if (anchorRef.current?.contains(e.target)) return;
      onClose();
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [anchorRef, onClose]);

  // Keyboard focus follows the focused day.
  useEffect(() => {
    gridRef.current
      ?.querySelector(`[data-iso="${focusedIso}"]`)
      ?.focus({ preventScroll: true });
  }, [focusedIso, view]);

  const moveFocus = (next) => {
    setFocused(next);
    setView({ year: next.getFullYear(), month: next.getMonth() });
  };

  const stepMonth = (delta) => {
    const next = new Date(view.year, view.month + delta, 1);
    setView({ year: next.getFullYear(), month: next.getMonth() });
    // Keep the day of month where possible (31 → last day).
    const last = new Date(next.getFullYear(), next.getMonth() + 1, 0);
    setFocused(
      new Date(
        next.getFullYear(),
        next.getMonth(),
        Math.min(focused.getDate(), last.getDate()),
      ),
    );
  };

  const handleKeyDown = (e) => {
    const moves = {
      ArrowLeft: -1,
      ArrowRight: 1,
      ArrowUp: -7,
      ArrowDown: 7,
    };
    if (e.key in moves) {
      e.preventDefault();
      moveFocus(addDays(focused, moves[e.key]));
    } else if (e.key === "PageUp") {
      e.preventDefault();
      stepMonth(-1);
    } else if (e.key === "PageDown") {
      e.preventDefault();
      stepMonth(1);
    } else if (e.key === "Escape") {
      // Don't let Escape also close a surrounding popup / form.
      e.preventDefault();
      e.stopPropagation();
      anchorRef.current?.focus?.();
      onClose();
    }
  };

  const days = monthGrid(view.year, view.month);

  return createPortal(
    <div
      ref={popRef}
      id={id}
      className="date-picker"
      role="dialog"
      aria-label={label}
      style={
        pos
          ? { top: pos.top, left: pos.left }
          : { top: 0, left: 0, visibility: "hidden" }
      }
      onKeyDown={handleKeyDown}
    >
      <div className="date-picker-head">
        <button
          type="button"
          className="date-picker-nav"
          aria-label="Vorheriger Monat"
          onClick={() => stepMonth(-1)}
        >
          <ChevronLeft size={18} strokeWidth={1.75} />
        </button>
        <span className="date-picker-month" aria-live="polite">
          {MONTH_FORMAT.format(new Date(view.year, view.month, 1))}
        </span>
        <button
          type="button"
          className="date-picker-nav"
          aria-label="Nächster Monat"
          onClick={() => stepMonth(1)}
        >
          <ChevronRight size={18} strokeWidth={1.75} />
        </button>
      </div>
      <div className="date-picker-grid" role="grid" ref={gridRef}>
        {WEEKDAYS.map((w) => (
          <span key={w} className="date-picker-weekday" role="columnheader">
            {w}
          </span>
        ))}
        {days.map((d) => {
          const iso = toIso(d);
          const outside = d.getMonth() !== view.month;
          const inRange =
            rangeStart && rangeEnd && iso >= rangeStart && iso <= rangeEnd;
          const classes = [
            "date-picker-day",
            outside && "is-outside",
            inRange && "is-in-range",
            iso === todayIso && "is-today",
            iso === value && "is-selected",
          ]
            .filter(Boolean)
            .join(" ");
          return (
            <button
              key={iso}
              type="button"
              role="gridcell"
              data-iso={iso}
              className={classes}
              tabIndex={iso === focusedIso ? 0 : -1}
              aria-selected={iso === value}
              aria-label={DAY_FORMAT.format(d)}
              disabled={disabled || Boolean(min && iso < min)}
              onClick={() => onSelect(iso)}
            >
              {d.getDate()}
            </button>
          );
        })}
      </div>
      <div className="date-picker-foot">
        <button
          type="button"
          className="date-picker-link"
          onClick={() => moveFocus(new Date())}
        >
          Heute
        </button>
        <span className="date-picker-foot-end">
          {onClear && value && (
            <button
              type="button"
              className="date-picker-link"
              onClick={onClear}
            >
              Löschen
            </button>
          )}
          <button type="button" className="date-picker-link" onClick={onClose}>
            Abbrechen
          </button>
        </span>
      </div>
    </div>,
    document.body,
  );
}

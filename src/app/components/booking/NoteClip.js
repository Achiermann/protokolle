"use client";

import { useEffect, useRef } from "react";

// One-line, fixed-width box for Kommentar / Feedback in Booking › Auswahl:
// longer text ends in "…" (CSS). Reports whether the text is cut off — or
// has line breaks the single line hides — so the row can offer its
// expand arrow.
export default function NoteClip({ text, onOverflowChange, children }) {
  // *** VARIABLES ***
  const ref = useRef(null);
  const lastRef = useRef(null);

  // *** FUNCTIONS/HANDLERS ***
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const check = () => {
      const cut =
        Boolean(text) &&
        (text.includes("\n") || el.scrollWidth > el.clientWidth + 1);
      if (cut !== lastRef.current) {
        lastRef.current = cut;
        onOverflowChange(cut);
      }
    };
    check();
    const observer = new ResizeObserver(check);
    observer.observe(el);
    return () => observer.disconnect();
  }, [text, onOverflowChange]);

  return (
    <div ref={ref} className="booking-note-clip">
      {children}
    </div>
  );
}

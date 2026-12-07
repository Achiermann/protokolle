"use client";

import { useEffect, useState } from "react";
import { CalendarPlus, Copy, RefreshCw } from "lucide-react";
import toast from "react-hot-toast";

// Einstellungen › Kalender-Abos: one of the caller's personal iCal links
// (served by /api/calendar/<token>.ics), one per kind, each with its own
// token and scope: this workspace only, or every workspace you belong to.
// Rendered as a subsection under the shared "Kalender-Abos" title
// (Settings), with the kind as its subtitle.
const FEEDS = {
  shows: { title: "Shows" },
  todos: { title: "ToDos" },
  fristen: {
    title: "Eingabefristen",
    hint: "Eingabefristen der Förderstellen in den Territorien Schweiz des Workspace (bei «Alle Workspaces»: aller deine Workspaces) und der schweizweiten.",
  },
};

const SCOPES = [
  { value: "workspace", label: "Nur dieser Workspace" },
  { value: "all", label: "Alle Workspaces" },
];

export default function CalendarFeed({ kind = "shows" }) {
  // *** VARIABLES ***
  const [url, setUrl] = useState(null);
  const [scope, setScope] = useState("workspace");
  const [busy, setBusy] = useState(false);

  // *** FUNCTIONS/HANDLERS ***
  const load = async (method = "GET") => {
    const response = await fetch(`/api/booking/calendar-feed?kind=${kind}`, {
      method,
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(data.error?.message || "Kalender-Link nicht verfügbar");
    }
    setUrl(data.url);
    if (data.scope) setScope(data.scope);
  };

  const handleScope = async (next) => {
    if (next === scope) return;
    const previous = scope;
    setScope(next);
    try {
      const response = await fetch(`/api/booking/calendar-feed?kind=${kind}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ scope: next }),
      });
      if (!response.ok) throw new Error();
    } catch {
      setScope(previous);
      toast.error("Einstellung konnte nicht gespeichert werden");
    }
  };

  useEffect(() => {
    load().catch((error) => toast.error(error.message));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      toast.success("Link kopiert");
    } catch {
      toast.error("Kopieren fehlgeschlagen");
    }
  };

  const handleRotate = async () => {
    if (
      !confirm(
        "Neuen Link erzeugen? Der bisherige Link funktioniert danach nicht mehr – bestehende Abos müssen neu eingerichtet werden.",
      )
    )
      return;
    setBusy(true);
    try {
      await load("POST");
      toast.success("Neuer Link erzeugt");
    } catch (error) {
      toast.error(error.message);
    } finally {
      setBusy(false);
    }
  };

  // webcal:// makes Apple/Outlook open their "subscribe" dialog directly.
  const webcalUrl = url?.replace(/^https?:/, "webcal:");

  return (
    <div className="settings-calendar-feed">
      <h4 className="settings-subsection-title">{FEEDS[kind].title}</h4>
      {url ? (
        <>
          {FEEDS[kind].hint && (
            <p className="settings-hint">{FEEDS[kind].hint}</p>
          )}
          <div className="member-toggle-group settings-calendar-scope">
            {SCOPES.map((option) => (
              <button
                key={option.value}
                type="button"
                className={`member-toggle ${scope === option.value ? "member-toggle-selected" : ""}`}
                onClick={() => handleScope(option.value)}
              >
                {option.label}
              </button>
            ))}
          </div>
          <input
            type="text"
            className="settings-calendar-url"
            value={url}
            readOnly
            aria-label={`Kalender-Abo ${FEEDS[kind].title} Link`}
            onFocus={(e) => e.target.select()}
          />
          <div className="settings-calendar-actions">
            <a className="settings-calendar-subscribe" href={webcalUrl}>
              <CalendarPlus size={16} />
              Im Kalender abonnieren
            </a>
            <button type="button" className="secondary" onClick={handleCopy}>
              <Copy size={16} />
              Link kopieren
            </button>
            <button
              type="button"
              className="secondary"
              onClick={handleRotate}
              disabled={busy}
            >
              <RefreshCw size={16} />
              Neuen Link erzeugen
            </button>
          </div>
        </>
      ) : (
        <p className="settings-hint">Link wird geladen…</p>
      )}
    </div>
  );
}

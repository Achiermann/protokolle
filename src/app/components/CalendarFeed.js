"use client";

import { useEffect, useState } from "react";
import { CalendarPlus, Copy, RefreshCw } from "lucide-react";
import toast from "react-hot-toast";

// Einstellungen › Kalender-Abo: the caller's personal iCal link with every
// booking show they can see (served by /api/calendar/<token>.ics).
export default function CalendarFeed() {
  // *** VARIABLES ***
  const [url, setUrl] = useState(null);
  const [busy, setBusy] = useState(false);

  // *** FUNCTIONS/HANDLERS ***
  const load = async (method = "GET") => {
    const response = await fetch("/api/booking/calendar-feed", { method });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(data.error?.message || "Kalender-Link nicht verfügbar");
    }
    setUrl(data.url);
  };

  useEffect(() => {
    load().catch((error) => toast.error(error.message));
  }, []);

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
    <section className="settings-section">
      <h3 className="settings-section-title">Kalender-Abo</h3>
      <p className="settings-hint">
        Alle Shows als Kalender-Abo. Neue und geänderte Shows erscheinen
        automatisch. Der Link ist persönlich – nicht weitergeben.
      </p>
      {url ? (
        <>
          <input
            type="text"
            className="settings-calendar-url"
            value={url}
            readOnly
            aria-label="Kalender-Link"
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
    </section>
  );
}

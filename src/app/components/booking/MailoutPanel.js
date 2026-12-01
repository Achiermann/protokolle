"use client";

import { useEffect, useMemo, useState } from "react";
import toast from "react-hot-toast";
import { Send } from "lucide-react";
import {
  fieldLabel,
  fieldValues,
  missingFields,
  renderBody,
  renderSubject,
} from "@/lib/mailout";
import { useMailoutStore } from "../../stores/useMailoutStore";
import MailTemplateEditor from "./MailTemplateEditor";
import "../../../styles/booking/mailout.css";

// Booking › Auswahl › Neues Mailout (under the table): the venues are ticked
// in the table's Mailout column; here the Mail-Vorlage is chosen and each
// venue's mail previewed — and editable, per venue, before it goes out. The
// app then writes one personalised mail per venue from the user's connected
// mailbox: as drafts (nothing sent) or sent right away (SMTP).
export default function MailoutPanel({
  project,
  venues,
  onClose,
  onOpenMailout,
  onOpenSettings,
}) {
  // *** VARIABLES ***
  const templates = useMailoutStore((state) => state.templates);
  const templatesLoaded = useMailoutStore((state) => state.templatesLoaded);
  const ensureTemplates = useMailoutStore((state) => state.ensureTemplates);
  const account = useMailoutStore((state) => state.account);
  const accountLoaded = useMailoutStore((state) => state.accountLoaded);
  const ensureAccount = useMailoutStore((state) => state.ensureAccount);
  const createDrafts = useMailoutStore((state) => state.createDrafts);
  const syncProject = useMailoutStore((state) => state.syncProject);

  const [templateId, setTemplateId] = useState("");
  const [previewId, setPreviewId] = useState(null);
  // "draft" | "send" while a request runs.
  const [busy, setBusy] = useState(null);
  // Mails edited in the preview: { [venueId]: { subject, body_html } }.
  const [overrides, setOverrides] = useState({});
  // Bumped to reload a venue's editor after "Änderungen verwerfen".
  const [resets, setResets] = useState({});

  const template =
    templates.find((t) => t.id === templateId) || templates[0] || null;
  // `venues` = the ones ticked in the table's Mailout column.
  const chosen = venues;
  const previewVenue =
    venues.find((v) => v.id === previewId) || venues[0] || null;
  // Empty fields the template uses for the previewed venue.
  const previewNotes =
    template && previewVenue
      ? missingFields(template, previewVenue, project).map(
          (key) => `${fieldLabel(key)} ist leer`,
        )
      : [];
  // The venue's mail: as edited, else the template filled in for it.
  const preview = useMemo(() => {
    if (!template || !previewVenue) return null;
    const own = overrides[previewVenue.id];
    if (own) return { subject: own.subject, html: own.body_html };
    const values = fieldValues(previewVenue, project);
    return {
      subject: renderSubject(template.subject, values),
      html: renderBody(template.body_html, values),
    };
  }, [template, previewVenue, project, overrides]);
  const editedIds = new Set(Object.keys(overrides));
  const canSend = Boolean(account?.smtp_host);

  // *** FUNCTIONS/HANDLERS ***
  useEffect(() => {
    ensureTemplates().catch((error) => toast.error(error.message));
    ensureAccount().catch((error) => toast.error(error.message));
  }, [ensureTemplates, ensureAccount]);

  // A different template makes the edits (based on the old one) obsolete.
  const handleTemplateChange = (id) => {
    if (
      Object.keys(overrides).length > 0 &&
      !window.confirm("Die Änderungen in der Vorschau gehen verloren. Weiter?")
    ) {
      return;
    }
    setOverrides({});
    setTemplateId(id);
  };

  const handleEdit = (venueId, subject, body_html) =>
    setOverrides((prev) => ({ ...prev, [venueId]: { subject, body_html } }));

  const handleDiscard = (venueId) => {
    setOverrides((prev) => {
      const next = { ...prev };
      delete next[venueId];
      return next;
    });
    setResets((prev) => ({ ...prev, [venueId]: (prev[venueId] || 0) + 1 }));
  };

  // Only the venues still ticked take their edits along.
  const overridesFor = (ids) =>
    Object.fromEntries(
      Object.entries(overrides).filter(([id]) => ids.includes(id)),
    );

  const handleRun = async (mode) => {
    if (!template || chosen.length === 0) return;
    const count = chosen.length;
    if (
      mode === "send" &&
      !window.confirm(
        `${count} ${count === 1 ? "Mail" : "Mails"} jetzt an ${chosen.map((v) => v.name).join(", ")} senden? Das lässt sich nicht rückgängig machen.`,
      )
    ) {
      return;
    }
    const ids = chosen.map((v) => v.id);
    setBusy(mode);
    try {
      const result = await createDrafts(project.id, template.id, ids, {
        mode,
        overrides: overridesFor(ids),
      });
      const done = mode === "send" ? result.sent : result.created;
      if (done > 0) {
        toast.success(
          mode === "send"
            ? `${done} ${done === 1 ? "Mail" : "Mails"} gesendet`
            : `${done} ${done === 1 ? "Entwurf" : "Entwürfe"} in „${result.folder}“ erstellt`,
        );
      }
      if (result.failed?.length) {
        toast.error(
          `Fehlgeschlagen: ${result.failed.map((f) => f.to).join(", ")}`,
        );
      }
      // Sent mails sit in Gesendet now: update the Status right away.
      if (mode === "send" && done > 0) {
        syncProject(project.id, { force: true }).catch((error) =>
          toast.error(error.message),
        );
      }
      if (done > 0 && !result.failed?.length) onClose();
    } catch (error) {
      toast.error(error.message);
    } finally {
      setBusy(null);
    }
  };

  return (
    <section className="booking-sheet mailout-panel">
      <h3 className="booking-card-title">Neues Mailout</h3>

      {accountLoaded && !account && (
        <p className="mailout-warning">
          Noch kein Mail-Konto verbunden — die Entwürfe brauchen ein Postfach.{" "}
          <button type="button" className="secondary" onClick={onOpenSettings}>
            Zu Einstellungen › Mail-Konto
          </button>
        </p>
      )}

      {templatesLoaded && templates.length === 0 ? (
        <p className="mailout-warning">
          Noch keine Mail-Vorlage.{" "}
          <button type="button" className="secondary" onClick={onOpenMailout}>
            Vorlage anlegen
          </button>
        </p>
      ) : (
        <div className="mailout-panel-template">
          <label htmlFor="mailout-template">Mail-Vorlage</label>
          <select
            id="mailout-template"
            value={template?.id || ""}
            onChange={(e) => handleTemplateChange(e.target.value)}
          >
            {templates.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </div>
      )}

      {venues.length === 0 && (
        <p className="booking-muted">
          Keine Venue angehakt — oben in der Spalte „Mailout“ anwählen.
        </p>
      )}

      {preview && (
        <div className="mailout-preview">
          {/* The ticked venues: click one to preview its mail. */}
          <div
            className="mailout-preview-venues"
            role="tablist"
            aria-label="Vorschau für"
          >
            {venues.map((v) => (
              <button
                key={v.id}
                type="button"
                role="tab"
                aria-selected={previewVenue.id === v.id}
                className={`booking-project-pill ${previewVenue.id === v.id ? "active" : ""}`}
                onClick={() => setPreviewId(v.id)}
              >
                {v.name}
                {editedIds.has(v.id) && " ✎"}
              </button>
            ))}
          </div>
          {previewNotes.length > 0 && (
            <p className="mailout-preview-note">{previewNotes.join(" · ")}</p>
          )}
          <p className="mailout-preview-subject">
            <strong>An:</strong> {previewVenue.contact_email}
          </p>
          <p className="booking-muted mailout-preview-hint">
            Vorschau — direkt bearbeitbar. Änderungen gelten nur für die Mail an{" "}
            {previewVenue.name}.
            {editedIds.has(previewVenue.id) && (
              <>
                {" "}
                <button
                  type="button"
                  className="secondary"
                  onClick={() => handleDiscard(previewVenue.id)}
                >
                  Änderungen verwerfen
                </button>
              </>
            )}
          </p>
          <MailTemplateEditor
            key={`${template.id}:${previewVenue.id}:${resets[previewVenue.id] || 0}`}
            subject={preview.subject}
            bodyHtml={preview.html}
            onChange={(subject, body) =>
              handleEdit(previewVenue.id, subject, body)
            }
          />
        </div>
      )}

      <div className="mailout-actions">
        <button
          type="button"
          className="secondary"
          onClick={() => handleRun("draft")}
          disabled={
            Boolean(busy) || !template || !account || chosen.length === 0
          }
        >
          {busy === "draft"
            ? "Entwürfe werden erstellt…"
            : `${chosen.length} ${chosen.length === 1 ? "Entwurf" : "Entwürfe"} erstellen`}
        </button>
        <button
          type="button"
          className="secondary"
          onClick={() => handleRun("send")}
          disabled={
            Boolean(busy) || !template || !canSend || chosen.length === 0
          }
          title={
            canSend
              ? undefined
              : "Zum Senden unter Einstellungen › Mail-Konto den SMTP-Server ergänzen"
          }
        >
          <Send size={16} />
          {busy === "send"
            ? "Wird gesendet…"
            : `${chosen.length} ${chosen.length === 1 ? "Mail" : "Mails"} jetzt senden`}
        </button>
        <button
          type="button"
          className="secondary"
          onClick={onClose}
          disabled={Boolean(busy)}
        >
          Abbrechen
        </button>
      </div>
    </section>
  );
}

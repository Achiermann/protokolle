"use client";

import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { Plus } from "lucide-react";
import { useMailoutStore } from "../../stores/useMailoutStore";
import MailTemplateEditor from "./MailTemplateEditor";
import "../../../styles/entry-list.css";
import "../../../styles/booking/booking.css";
import "../../../styles/booking/mailout.css";

// Sidebar › Mailvorlagen: the workspace's Mail-Vorlagen (one pill each, like
// the projects) with the editor of the chosen one. The Mail-Konto lives in
// Einstellungen.
export default function MailTemplates() {
  // *** VARIABLES ***
  const templates = useMailoutStore((state) => state.templates);
  const templatesLoaded = useMailoutStore((state) => state.templatesLoaded);
  const ensureTemplates = useMailoutStore((state) => state.ensureTemplates);
  const createTemplate = useMailoutStore((state) => state.createTemplate);
  const updateTemplate = useMailoutStore((state) => state.updateTemplate);
  const deleteTemplate = useMailoutStore((state) => state.deleteTemplate);
  const [selectedId, setSelectedId] = useState(null);
  // Unsaved edits: { id, name, subject, body_html }. Only counts while it
  // belongs to the open template — otherwise the template itself is shown,
  // so switching / creating never carries the previous text along.
  const [draftState, setDraftState] = useState(null);
  const [busy, setBusy] = useState(false);

  const template =
    templates.find((t) => t.id === selectedId) || templates[0] || null;
  const draft = !template
    ? null
    : draftState?.id === template.id
      ? draftState
      : {
          id: template.id,
          name: template.name,
          subject: template.subject || "",
          body_html: template.body_html || "",
        };
  const setDraft = (updates) =>
    setDraftState((prev) => ({
      ...(prev?.id === template.id ? prev : draft),
      ...updates,
      id: template.id,
    }));
  const dirty =
    Boolean(template && draft) &&
    (draft.name !== template.name ||
      draft.subject !== (template.subject || "") ||
      draft.body_html !== (template.body_html || ""));

  // *** FUNCTIONS/HANDLERS ***
  useEffect(() => {
    ensureTemplates().catch((error) => toast.error(error.message));
  }, [ensureTemplates]);

  const confirmLeave = () =>
    !dirty || window.confirm("Ungespeicherte Änderungen verwerfen?");

  const handleSelect = (id) => {
    if (id === template?.id || !confirmLeave()) return;
    setSelectedId(id);
  };

  const handleNew = async () => {
    if (!confirmLeave()) return;
    const names = new Set(templates.map((t) => t.name));
    let name = "Neue Mail-Vorlage";
    for (let n = 2; names.has(name); n += 1) name = `Neue Mail-Vorlage ${n}`;
    setBusy(true);
    try {
      const item = await createTemplate({ name, subject: "", body_html: "" });
      setSelectedId(item.id);
    } catch (error) {
      toast.error(error.message);
    } finally {
      setBusy(false);
    }
  };

  const handleSave = async () => {
    if (!template || !draft) return;
    if (!draft.name.trim()) {
      toast.error("Die Vorlage braucht einen Namen");
      return;
    }
    setBusy(true);
    try {
      const { name, subject, body_html } = draft;
      await updateTemplate(template.id, { name, subject, body_html });
      // The saved (server-sanitized) template is the new baseline.
      setDraftState(null);
      toast.success("Vorlage gespeichert");
    } catch (error) {
      toast.error(error.message);
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    if (!template) return;
    if (!window.confirm(`Vorlage „${template.name}“ löschen?`)) return;
    setBusy(true);
    try {
      await deleteTemplate(template.id);
      setSelectedId(null);
    } catch (error) {
      toast.error(error.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="entry-list booking mailout">
      <div className="entry-list-toolbar booking-toolbar">
        <div className="entry-list-header">
          <h2 className="section-title">Mailvorlagen</h2>
        </div>
        <div className="booking-project-picker" role="tablist">
          {templates.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={template?.id === t.id}
              className={`booking-project-pill ${template?.id === t.id ? "active" : ""}`}
              onClick={() => handleSelect(t.id)}
            >
              {t.name}
            </button>
          ))}
          <button
            type="button"
            className="booking-project-pill booking-add-button"
            onClick={handleNew}
            disabled={busy}
          >
            <Plus size={14} />
            Neue Mail-Vorlage
          </button>
        </div>
      </div>

      {!templatesLoaded && <p>Vorlagen werden geladen...</p>}

      {templatesLoaded && templates.length === 0 && (
        <div className="entry-list-empty">
          <p>
            Noch keine Mail-Vorlagen. Mit „+ Neue Mail-Vorlage“ eine anlegen —
            mit „Feld“ setzt du Venue, Kontakt usw. ein, die beim Mailout pro
            Venue ausgefüllt werden.
          </p>
        </div>
      )}

      {template && draft && (
        <section className="booking-sheet mailout-template">
          <label className="mailout-editor-label" htmlFor="mailout-name">
            Name der Vorlage
          </label>
          <input
            id="mailout-name"
            className="mailout-editor-name"
            value={draft.name}
            onChange={(e) => setDraft({ name: e.target.value })}
          />
          <MailTemplateEditor
            key={template.id}
            subject={draft.subject}
            bodyHtml={draft.body_html}
            onChange={(subject, body_html) => setDraft({ subject, body_html })}
          />
          <div className="mailout-actions">
            <button
              type="button"
              className="secondary"
              onClick={handleSave}
              disabled={busy || !dirty}
            >
              {dirty ? "Speichern" : "Gespeichert"}
            </button>
            <button
              type="button"
              className="secondary"
              onClick={handleDelete}
              disabled={busy}
            >
              Löschen
            </button>
          </div>
        </section>
      )}
    </div>
  );
}

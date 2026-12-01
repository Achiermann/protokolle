"use client";

import { useEffect, useRef, useState } from "react";
import toast from "react-hot-toast";
import {
  Bold,
  Braces,
  ChevronDown,
  ImagePlus,
  Italic,
  Link,
  List,
  ListOrdered,
  Underline,
} from "lucide-react";
import {
  MAIL_FIELDS,
  fieldChip,
  fromEditorHtml,
  toEditorHtml,
} from "@/lib/mailout";
import { uploadMailImage } from "../../stores/useMailoutStore";
import "../../../styles/booking/mailout.css";

// Rich-text editor of a Mail-Vorlage: Betreff + Text with B / I / U, lists,
// links, images and "Feld" placeholders (chips in the text, {{key}} in the
// Betreff). Uncontrolled like the Protokolle editor: the DOM is seeded once
// per template (key the component by template id), changes go out through
// onChange(subject, bodyHtml) in storage form.
export default function MailTemplateEditor({ subject, bodyHtml, onChange }) {
  // *** VARIABLES ***
  const bodyRef = useRef(null);
  const subjectRef = useRef(null);
  const fileRef = useRef(null);
  const fieldMenuRef = useRef(null);
  // Where "Feld" inserts: the field focused last ("subject" | "body").
  const lastFocusRef = useRef("body");
  // Caret in the text, kept while the file dialog / field menu has focus.
  const savedRangeRef = useRef(null);
  const [subjectValue, setSubjectValue] = useState(subject || "");
  const [fieldMenuOpen, setFieldMenuOpen] = useState(false);
  const [uploading, setUploading] = useState(false);

  // *** FUNCTIONS/HANDLERS ***
  useEffect(() => {
    if (bodyRef.current) bodyRef.current.innerHTML = toEditorHtml(bodyHtml);
    // Seed once per mount; the parent remounts per template.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!fieldMenuOpen) return undefined;
    const close = (e) => {
      if (!fieldMenuRef.current?.contains(e.target)) setFieldMenuOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [fieldMenuOpen]);

  const emit = (nextSubject = subjectValue) =>
    onChange(nextSubject, fromEditorHtml(bodyRef.current?.innerHTML || ""));

  const saveRange = () => {
    const selection = window.getSelection();
    if (!selection?.rangeCount) return;
    const range = selection.getRangeAt(0);
    if (bodyRef.current?.contains(range.commonAncestorContainer)) {
      savedRangeRef.current = range.cloneRange();
    }
  };

  const restoreRange = () => {
    bodyRef.current?.focus();
    const range = savedRangeRef.current;
    if (!range) return;
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
  };

  const exec = (command, value) => {
    restoreRange();
    document.execCommand(command, false, value);
    saveRange();
    emit();
  };

  // Inserts inline nodes right at the caret, without execCommand: Chrome's
  // insertHTML splits the line around a non-editable chip (the field then
  // landed on a new line). Without a caret, appends at the end.
  const insertHtml = (html) => {
    const body = bodyRef.current;
    if (!body) return;
    body.focus();
    let range = savedRangeRef.current;
    if (!range || !body.contains(range.commonAncestorContainer)) {
      range = document.createRange();
      range.selectNodeContents(body);
      range.collapse(false);
    }
    range.deleteContents();
    const fragment = range.createContextualFragment(html);
    const last = fragment.lastChild;
    range.insertNode(fragment);
    if (last) {
      range.setStartAfter(last);
      range.collapse(true);
    }
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
    savedRangeRef.current = range.cloneRange();
    emit();
  };

  const handleLink = () => {
    const url = window.prompt("Link (https://…)", "https://");
    if (!url || url === "https://") return;
    if (!/^(https?:\/\/|mailto:)/i.test(url)) {
      toast.error("Link muss mit https:// oder mailto: beginnen");
      return;
    }
    exec("createLink", url);
  };

  const handleInsertField = (key) => {
    setFieldMenuOpen(false);
    if (lastFocusRef.current === "subject" && subjectRef.current) {
      const input = subjectRef.current;
      const start = input.selectionStart ?? subjectValue.length;
      const end = input.selectionEnd ?? start;
      const token = `{{${key}}}`;
      const next =
        subjectValue.slice(0, start) + token + subjectValue.slice(end);
      setSubjectValue(next);
      emit(next);
      requestAnimationFrame(() => {
        input.focus();
        input.setSelectionRange(start + token.length, start + token.length);
      });
      return;
    }
    // Chip plus a space, so typing continues after it.
    insertHtml(`${fieldChip(key)} `);
  };

  const handleImage = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setUploading(true);
    try {
      const url = await uploadMailImage(file);
      insertHtml(`<img src="${url}" alt="">`);
    } catch (error) {
      toast.error(error.message);
    } finally {
      setUploading(false);
    }
  };

  // Toolbar buttons keep the caret in the text (no focus steal on press).
  const keepFocus = (e) => e.preventDefault();

  return (
    <div className="mailout-editor">
      <label className="mailout-editor-label" htmlFor="mailout-subject">
        Betreff
      </label>
      <input
        id="mailout-subject"
        ref={subjectRef}
        className="mailout-editor-subject"
        value={subjectValue}
        placeholder="z.B. Anfrage {{projekt}} – {{venue}}"
        onFocus={() => {
          lastFocusRef.current = "subject";
        }}
        onChange={(e) => {
          setSubjectValue(e.target.value);
          emit(e.target.value);
        }}
      />

      <span className="mailout-editor-label">Text</span>
      <div className="mailout-editor-toolbar" role="toolbar">
        <button
          type="button"
          className="secondary"
          title="Fett"
          aria-label="Fett"
          onMouseDown={keepFocus}
          onClick={() => exec("bold")}
        >
          <Bold size={16} />
        </button>
        <button
          type="button"
          className="secondary"
          title="Kursiv"
          aria-label="Kursiv"
          onMouseDown={keepFocus}
          onClick={() => exec("italic")}
        >
          <Italic size={16} />
        </button>
        <button
          type="button"
          className="secondary"
          title="Unterstrichen"
          aria-label="Unterstrichen"
          onMouseDown={keepFocus}
          onClick={() => exec("underline")}
        >
          <Underline size={16} />
        </button>
        <button
          type="button"
          className="secondary"
          title="Liste"
          aria-label="Liste"
          onMouseDown={keepFocus}
          onClick={() => exec("insertUnorderedList")}
        >
          <List size={16} />
        </button>
        <button
          type="button"
          className="secondary"
          title="Nummerierte Liste"
          aria-label="Nummerierte Liste"
          onMouseDown={keepFocus}
          onClick={() => exec("insertOrderedList")}
        >
          <ListOrdered size={16} />
        </button>
        <button
          type="button"
          className="secondary"
          title="Link"
          aria-label="Link"
          onMouseDown={keepFocus}
          onClick={handleLink}
        >
          <Link size={16} />
        </button>
        <button
          type="button"
          className="secondary"
          title="Bild hochladen"
          aria-label="Bild hochladen"
          disabled={uploading}
          onMouseDown={keepFocus}
          onClick={() => fileRef.current?.click()}
        >
          <ImagePlus size={16} />
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="image/png,image/jpeg,image/gif,image/webp"
          className="mailout-editor-file"
          onChange={handleImage}
        />
        <div className="mailout-field-picker" ref={fieldMenuRef}>
          <button
            type="button"
            className="secondary"
            aria-haspopup="menu"
            aria-expanded={fieldMenuOpen}
            onMouseDown={keepFocus}
            onClick={() => setFieldMenuOpen((open) => !open)}
          >
            <Braces size={16} />
            Feld
            <ChevronDown size={14} />
          </button>
          {fieldMenuOpen && (
            <div className="mailout-field-menu" role="menu">
              {MAIL_FIELDS.map((field) => (
                <button
                  key={field.key}
                  type="button"
                  role="menuitem"
                  onMouseDown={keepFocus}
                  onClick={() => handleInsertField(field.key)}
                >
                  {field.label}
                </button>
              ))}
            </div>
          )}
        </div>
        {uploading && (
          <span className="booking-muted">Bild wird hochgeladen…</span>
        )}
      </div>
      <div
        ref={bodyRef}
        className="mailout-editor-body"
        contentEditable
        suppressContentEditableWarning
        role="textbox"
        aria-multiline="true"
        aria-label="Text der Mail"
        onFocus={() => {
          lastFocusRef.current = "body";
        }}
        onInput={() => {
          saveRange();
          emit();
        }}
        onKeyUp={saveRange}
        onMouseUp={saveRange}
        onBlur={saveRange}
      />
    </div>
  );
}

// Booking › Mailout: placeholders and HTML handling shared by the template
// editor (client) and the draft builder (server). No server-only imports.

// Fields a template can hold. Stored in subject/body as {{key}}; the editor
// shows them as chips. value(venue, project) → the text for one recipient.
const firstName = (v) => v?.contact_name?.trim().split(/\s+/)[0] || "";

// Anrede (autom.): by the contact's Geschlecht (Venues › Kontakt).
// W → "Liebe Anna,", M → "Lieber Nick,", D → "Hallo Kim,". Without a
// Geschlecht (or without a name) → "Liebes Bar 59-Team," — contact names are
// often notes ("Booker Jan …", "Kontaktformular"), so only a set Geschlecht
// makes the greeting personal.
function salutation(v) {
  const first = firstName(v);
  if (first && v?.contact_gender === "W") return `Liebe ${first},`;
  if (first && v?.contact_gender === "M") return `Lieber ${first},`;
  if (first && v?.contact_gender === "D") return `Hallo ${first},`;
  return `Liebes ${v?.name || "Venue"}-Team,`;
}

export const MAIL_FIELDS = [
  { key: "anrede", label: "Anrede (autom.)", value: salutation },
  { key: "venue", label: "Venue", value: (v) => v?.name },
  { key: "kontakt", label: "Kontakt", value: (v) => v?.contact_name },
  { key: "vorname", label: "Kontakt (Vorname)", value: firstName },
  { key: "stadt", label: "Stadt", value: (v) => v?.city },
  { key: "projekt", label: "Projekt", value: (v, p) => p?.name },
];

const FIELD_KEYS = MAIL_FIELDS.map((f) => f.key);
const TOKEN = /\{\{\s*([a-z]+)\s*\}\}/g;
const FIELD_SPAN =
  /<span\b[^>]*\bdata-field="([a-z]+)"[^>]*>[\s\S]*?<\/span>/gi;

export const fieldLabel = (key) =>
  MAIL_FIELDS.find((f) => f.key === key)?.label || key;

const escapeHtml = (text) =>
  String(text ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

export function fieldValues(venue, project) {
  const values = {};
  for (const field of MAIL_FIELDS) {
    values[field.key] = (field.value(venue, project) || "").trim();
  }
  return values;
}

// Fields a template uses that are empty for this venue (warned about in the
// Mailout dialog: "Lieber ," is worse than no mail).
export function missingFields(template, venue, project) {
  const values = fieldValues(venue, project);
  const used = new Set();
  for (const text of [template?.subject, template?.body_html]) {
    for (const [, key] of String(text || "").matchAll(TOKEN)) used.add(key);
  }
  return [...used].filter((key) => FIELD_KEYS.includes(key) && !values[key]);
}

export function renderSubject(subject, values) {
  return String(subject || "").replace(TOKEN, (match, key) =>
    FIELD_KEYS.includes(key) ? values[key] || "" : match,
  );
}

export function renderBody(html, values) {
  return String(html || "").replace(TOKEN, (match, key) =>
    FIELD_KEYS.includes(key) ? escapeHtml(values[key]) : match,
  );
}

// Plain-text alternative of a rendered body.
export function htmlToText(html) {
  return String(html || "")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|h[1-3]|li)>/gi, "\n")
    .replace(/<li[^>]*>/gi, "• ")
    .replace(/<img[^>]*>/gi, "")
    .replace(/<a [^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/gi, "$2 ($1)")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, "&")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

// --- template HTML --------------------------------------------------------

const ALLOWED_TAGS = [
  "p",
  "div",
  "br",
  "b",
  "strong",
  "i",
  "em",
  "u",
  "a",
  "img",
  "ul",
  "ol",
  "li",
  "h1",
  "h2",
  "h3",
];

const attr = (attrs, name) => {
  const match = attrs.match(
    new RegExp(`\\b${name}\\s*=\\s*("([^"]*)"|'([^']*)')`, "i"),
  );
  return match ? (match[2] ?? match[3]) : null;
};

const safeUrl = (url, schemes) => {
  const value = String(url || "")
    .replace(/&amp;/g, "&")
    .trim();
  return schemes.some((s) => value.toLowerCase().startsWith(s)) ? value : null;
};

// Whitelist sanitizer for template bodies: formatting, lists, links
// (http/https/mailto) and images (https). Every other tag/attribute goes;
// {{field}} tokens are plain text and pass through untouched.
export function sanitizeMailHtml(html) {
  if (!html) return "";
  let out = String(html).replace(/<(script|style)[\s\S]*?<\/\1>/gi, "");
  out = out.replace(/<!--[\s\S]*?-->/g, "");
  out = out.replace(
    /<(\/?)([a-zA-Z0-9]+)([^>]*?)\/?>/g,
    (match, slash, tag, attrs) => {
      const name = tag.toLowerCase();
      if (!ALLOWED_TAGS.includes(name)) return "";
      if (slash) return name === "img" || name === "br" ? "" : `</${name}>`;
      if (name === "a") {
        const href = safeUrl(attr(attrs, "href"), [
          "https://",
          "http://",
          "mailto:",
        ]);
        return href ? `<a href="${escapeHtml(href)}">` : "<a>";
      }
      if (name === "img") {
        const src = safeUrl(attr(attrs, "src"), ["https://"]);
        if (!src) return "";
        const alt = attr(attrs, "alt") || "";
        return `<img src="${escapeHtml(src)}" alt="${escapeHtml(alt)}">`;
      }
      return `<${name}>`;
    },
  );
  return out;
}

// Editor ↔ storage. The editor shows a field as a non-editable chip; stored
// it is the bare {{key}} token.
export function toEditorHtml(stored) {
  return sanitizeMailHtml(stored).replace(TOKEN, (match, key) =>
    FIELD_KEYS.includes(key) ? fieldChip(key) : match,
  );
}

export function fromEditorHtml(html) {
  return sanitizeMailHtml(
    String(html || "").replace(FIELD_SPAN, (match, key) =>
      FIELD_KEYS.includes(key) ? `{{${key}}}` : "",
    ),
  );
}

export const fieldChip = (key) =>
  `<span class="mail-field" contenteditable="false" data-field="${key}">${escapeHtml(fieldLabel(key))}</span>`;

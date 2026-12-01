import crypto from "node:crypto";
import { AuthenticationFailure, ImapFlow } from "imapflow";
import MailComposer from "nodemailer/lib/mail-composer";
import { createTransport } from "nodemailer";
import { simpleParser } from "mailparser";
import { htmlToText } from "./mailout";

// Server-only. Booking › Mailout writes drafts straight into the user's own
// mailbox over IMAP (APPEND into the Drafts folder, flagged \Draft). Nothing
// is ever sent from here — the user sends the drafts from their mail app.

// --- password at rest -----------------------------------------------------
// AES-256-GCM. Key: MAIL_ENCRYPTION_KEY (any long random string) if set,
// otherwise derived from the service-role key, which is server-only anyway.
// Rotating either key only means reconnecting the mailbox once.
function encryptionKey() {
  const secret =
    process.env.MAIL_ENCRYPTION_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!secret) throw new Error("Kein Schlüssel für Mail-Passwörter gesetzt");
  return crypto.createHash("sha256").update(`mailout:${secret}`).digest();
}

export function encryptSecret(plain) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", encryptionKey(), iv);
  const data = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return [iv, cipher.getAuthTag(), data]
    .map((b) => b.toString("base64"))
    .join(".");
}

export function decryptSecret(stored) {
  const [iv, tag, data] = String(stored)
    .split(".")
    .map((p) => Buffer.from(p, "base64"));
  const decipher = crypto.createDecipheriv("aes-256-gcm", encryptionKey(), iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(data), decipher.final()]).toString(
    "utf8",
  );
}

// --- IMAP -----------------------------------------------------------------

async function withImap(config, fn) {
  const client = new ImapFlow({
    host: config.imap_host,
    port: config.imap_port,
    secure: config.imap_secure,
    auth: { user: config.username, pass: config.password },
    logger: false,
    connectionTimeout: 15000,
    greetingTimeout: 15000,
  });
  await client.connect();
  try {
    return await fn(client);
  } finally {
    await client.logout().catch(() => {});
  }
}

// The folder flagged \Drafts (RFC 6154); otherwise one named like it.
async function findDraftsFolder(client) {
  const folders = await client.list();
  const special = folders.find((f) => f.specialUse === "\\Drafts");
  if (special) return special.path;
  const named = folders.find((f) =>
    /^(drafts|draft|entw(ü|u)rfe|brouillons|bozze)$/i.test(f.name),
  );
  return named?.path || null;
}

// Logs in and finds the Drafts folder. Throws a readable error on failure.
export async function verifyMailbox(config) {
  try {
    return await withImap(config, async (client) => {
      const drafts = await findDraftsFolder(client);
      if (!drafts) throw new Error("Kein Entwürfe-Ordner gefunden");
      return drafts;
    });
  } catch (error) {
    if (error instanceof AuthenticationFailure || error.authenticationFailed) {
      throw new Error(
        "Anmeldung fehlgeschlagen — Benutzer / App-Passwort prüfen",
      );
    }
    throw new Error(
      error.message || "Verbindung zum Mail-Server fehlgeschlagen",
    );
  }
}

// messages: [{ to, subject, html, text }]. One connection for all drafts.
// Returns { created, failed: [{ to, error }] }.
const fromOf = (config) =>
  config.from_name
    ? { name: config.from_name, address: config.email }
    : config.email;

// One message as raw MIME, with our template images embedded (cid:).
async function buildRaw(config, message, imageCache) {
  const { html, attachments } = await inlineImages(message.html, imageCache);
  return new MailComposer({
    from: fromOf(config),
    to: message.to,
    subject: message.subject,
    html,
    text: message.text,
    attachments,
  })
    .compile()
    .build();
}

// messages: [{ to, subject, html, text }]. One connection for all drafts.
// Returns { created, failed: [{ to, error }], folder }.
export async function appendDrafts(config, messages) {
  return withImap(config, async (client) => {
    const folder =
      config.drafts_folder || (await findDraftsFolder(client)) || "Drafts";
    const imageCache = new Map();
    let created = 0;
    const failed = [];
    for (const message of messages) {
      try {
        const raw = await buildRaw(config, message, imageCache);
        await client.append(folder, raw, ["\\Draft", "\\Seen"]);
        created += 1;
      } catch (error) {
        failed.push({ to: message.to, error: error.message });
      }
    }
    return { created, failed, folder };
  });
}

// --- sending (Mailout › Jetzt senden) -------------------------------------
// SMTP with the same login as IMAP. Port 465 = TLS from the start, anything
// else (587) = STARTTLS.
const smtpTransport = (config) =>
  createTransport({
    host: config.smtp_host,
    port: config.smtp_port || 465,
    secure: (config.smtp_port || 465) === 465,
    auth: { user: config.username, pass: config.password },
    connectionTimeout: 15000,
    greetingTimeout: 15000,
  });

export async function verifySmtp(config) {
  const transport = smtpTransport(config);
  try {
    await transport.verify();
  } catch (error) {
    throw new Error(
      /auth/i.test(error.message)
        ? "SMTP-Anmeldung fehlgeschlagen — Benutzer / App-Passwort prüfen"
        : `SMTP-Server nicht erreichbar: ${error.message}`,
    );
  } finally {
    transport.close();
  }
}

// Gmail files mails sent over SMTP into "Gesendet" by itself.
const savesSentItself = (config) => /(^|\.)gmail\.com$/i.test(config.imap_host);

// Sends each message and files a copy into the Sent folder (like a mail
// app does), so it shows up there and the Auswahl sync sees it.
// Returns { sent, failed: [{ to, error }] }.
export async function sendMails(config, messages) {
  const transport = smtpTransport(config);
  const imageCache = new Map();
  const sentRaw = [];
  const failed = [];
  try {
    for (const message of messages) {
      try {
        const raw = await buildRaw(config, message, imageCache);
        await transport.sendMail({
          envelope: { from: config.email, to: message.to },
          raw,
        });
        sentRaw.push(raw);
      } catch (error) {
        failed.push({ to: message.to, error: error.message });
      }
    }
  } finally {
    transport.close();
  }
  if (sentRaw.length && !savesSentItself(config)) {
    try {
      await withImap(config, async (client) => {
        const folder = await findFolder(client, "\\Sent", SENT_NAMES);
        if (!folder) return;
        for (const raw of sentRaw) await client.append(folder, raw, ["\\Seen"]);
      });
    } catch {
      // Sent anyway; only the copy in "Gesendet" is missing.
    }
  }
  return { sent: sentRaw.length, failed };
}

// Images uploaded into a template live in our own storage bucket; they are
// embedded into the draft (cid:) so recipients see them without "load remote
// images". Only our Supabase host is fetched; other URLs stay remote.
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

async function inlineImages(html, cache) {
  const ownHost = process.env.SUPABASE_URL
    ? new URL(process.env.SUPABASE_URL).host
    : null;
  const attachments = [];
  const used = new Map();
  const srcs = [...html.matchAll(/<img [^>]*src="([^"]+)"/g)].map((m) => m[1]);
  for (const src of new Set(srcs)) {
    const url = src.replace(/&amp;/g, "&");
    let host;
    try {
      host = new URL(url).host;
    } catch {
      continue;
    }
    if (host !== ownHost) continue;
    if (!cache.has(url)) cache.set(url, await fetchImage(url));
    const image = cache.get(url);
    if (!image) continue;
    const cid = `img${used.size + 1}@mailout`;
    used.set(src, cid);
    attachments.push({
      filename: url.split("/").pop(),
      content: image.content,
      contentType: image.contentType,
      cid,
    });
  }
  let out = html;
  for (const [src, cid] of used) {
    out = out.split(`src="${src}"`).join(`src="cid:${cid}"`);
  }
  return { html: out, attachments };
}

async function fetchImage(url) {
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(10000) });
    if (!response.ok) return null;
    const contentType = response.headers.get("content-type") || "";
    if (!contentType.startsWith("image/")) return null;
    const content = Buffer.from(await response.arrayBuffer());
    if (content.length > MAX_IMAGE_BYTES) return null;
    return { content, contentType };
  } catch {
    return null;
  }
}

// --- replies & sent mail --------------------------------------------------
// Booking › Auswahl reads the mailbox back: mails to a venue in the Sent
// folder (→ Angeschrieben / Nachgehakt) and replies from it in the inbox
// (→ Im Kontakt, Letzte Antwort).

// Mail providers anyone can sign up with. For these only the exact address
// counts; for a venue's own domain any sender of that domain does
// (booking@bar59.ch answering a mail to nick@bar59.ch).
const GENERIC_DOMAINS = new Set([
  "gmail.com",
  "googlemail.com",
  "icloud.com",
  "me.com",
  "mac.com",
  "msn.com",
  "msn.ch",
  "aol.com",
  "mail.com",
  "ymail.com",
  "proton.me",
  "protonmail.com",
  "protonmail.ch",
  "pm.me",
  "tutanota.com",
  "tutanota.de",
  "tuta.io",
  "tuta.com",
  "posteo.de",
  "posteo.net",
  "mailbox.org",
  "fastmail.com",
  "zoho.com",
  "web.de",
  "t-online.de",
  "freenet.de",
  "arcor.de",
  "online.de",
  "bluewin.ch",
  "bluemail.ch",
  "sunrise.ch",
  "hispeed.ch",
  "swissonline.ch",
  "quickline.ch",
  "vtxmail.ch",
  "green.ch",
  "solnet.ch",
  "gmx.li",
  "orange.fr",
  "free.fr",
  "wanadoo.fr",
  "laposte.net",
  "sfr.fr",
  "libero.it",
  "tiscali.it",
  "virgilio.it",
]);
const GENERIC_PREFIX = /^(gmx|hotmail|outlook|live|yahoo|yandex)\./;

const domainOf = (address) =>
  String(address || "")
    .toLowerCase()
    .split("@")[1] || "";

export function isGenericDomain(domain) {
  return GENERIC_DOMAINS.has(domain) || GENERIC_PREFIX.test(domain);
}

// Does `candidate` (a sender / recipient) belong to the venue at `target`?
export function addressMatches(target, candidate) {
  const a = String(target || "")
    .trim()
    .toLowerCase();
  const b = String(candidate || "")
    .trim()
    .toLowerCase();
  if (!a || !b) return false;
  if (a === b) return true;
  const domain = domainOf(a);
  return Boolean(domain) && !isGenericDomain(domain) && domainOf(b) === domain;
}

async function findFolder(client, specialUse, pattern) {
  const folders = await client.list();
  return (
    folders.find((f) => f.specialUse === specialUse)?.path ||
    folders.find((f) => pattern.test(f.name))?.path ||
    null
  );
}

const SENT_NAMES =
  /^(sent|sent items|sent messages|sent mail|gesendet|gesendete (elemente|objekte|nachrichten))$/i;

// Envelopes in `path` since `since` (newest last), at most MAX_SCAN.
const MAX_SCAN = 3000;

async function scanFolder(client, path, since, onMessage) {
  const lock = await client.getMailboxLock(path);
  try {
    const uids = await client.search({ since }, { uid: true });
    if (!uids?.length) return;
    const recent = uids.slice(-MAX_SCAN);
    for await (const msg of client.fetch(
      recent,
      { envelope: true, internalDate: true },
      { uid: true },
    )) {
      const date = msg.envelope?.date || msg.internalDate;
      if (date && date >= since) await onMessage(msg, new Date(date));
    }
  } finally {
    lock.release();
  }
}

const addressesOf = (list) =>
  (list || []).map((a) => a.address).filter(Boolean);

// The answer itself, without the quoted mail underneath.
const QUOTE_START = [
  /^\s*(am|on|le|il)\s.+(schrieb|wrote|a écrit|ha scritto)/i,
  /^\s*-{2,}\s*(original|ursprüngliche|urspr\u00fcngliche|forwarded|weitergeleitete)/i,
  /^\s*(von|from|de|da)\s*:\s*.+/i,
  /^\s*_{5,}\s*$/,
];
const MAX_REPLY_CHARS = 10000;

export function stripQuoted(text) {
  const lines = String(text || "")
    .replace(/\r\n/g, "\n")
    .split("\n");
  const out = [];
  for (const line of lines) {
    if (QUOTE_START.some((re) => re.test(line))) break;
    if (/^\s*>/.test(line)) continue;
    out.push(line);
  }
  return out
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
    .slice(0, MAX_REPLY_CHARS);
}

// targets: [{ key, address, since: Date, knownReplyAt: Date | null }].
// → { [key]: { sent: Date[], reply: { at, from, subject, text } | null } }
// The reply text is only downloaded when it is newer than knownReplyAt.
export async function scanMailbox(config, targets) {
  const result = Object.fromEntries(
    targets.map((t) => [t.key, { sent: [], reply: null }]),
  );
  if (targets.length === 0) return result;
  const since = new Date(Math.min(...targets.map((t) => t.since.getTime())));

  return withImap(config, async (client) => {
    const sentPath = await findFolder(client, "\\Sent", SENT_NAMES);
    if (sentPath) {
      await scanFolder(client, sentPath, since, (msg, date) => {
        const to = [
          ...addressesOf(msg.envelope.to),
          ...addressesOf(msg.envelope.cc),
        ];
        for (const t of targets) {
          if (date >= t.since && to.some((a) => addressMatches(t.address, a))) {
            result[t.key].sent.push(date);
          }
        }
      });
    }

    const latest = {}; // key → { uid, date, envelope }
    await scanFolder(client, "INBOX", since, (msg, date) => {
      const from = addressesOf(msg.envelope.from);
      for (const t of targets) {
        if (date < t.since) continue;
        if (!from.some((a) => addressMatches(t.address, a))) continue;
        if (!latest[t.key] || date > latest[t.key].date) {
          latest[t.key] = { uid: msg.uid, date, envelope: msg.envelope };
        }
      }
    });

    const wanted = targets.filter(
      (t) =>
        latest[t.key] &&
        (!t.knownReplyAt || latest[t.key].date > t.knownReplyAt),
    );
    if (wanted.length === 0) {
      for (const t of targets) {
        if (latest[t.key]) result[t.key].reply = { at: latest[t.key].date };
      }
      return result;
    }
    const lock = await client.getMailboxLock("INBOX");
    try {
      for (const t of targets) {
        const hit = latest[t.key];
        if (!hit) continue;
        if (!wanted.includes(t)) {
          result[t.key].reply = { at: hit.date }; // unchanged, keep stored text
          continue;
        }
        const from = hit.envelope.from?.[0];
        let text = "";
        try {
          const message = await client.fetchOne(
            String(hit.uid),
            { source: true },
            { uid: true },
          );
          const parsed = await simpleParser(message.source);
          text = stripQuoted(parsed.text || htmlToText(parsed.html || ""));
        } catch {
          text = "";
        }
        result[t.key].reply = {
          at: hit.date,
          from: from?.name ? `${from.name} <${from.address}>` : from?.address,
          subject: hit.envelope.subject || "",
          text,
          fresh: true,
        };
      }
    } finally {
      lock.release();
    }
    return result;
  });
}

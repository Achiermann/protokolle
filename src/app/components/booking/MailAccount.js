"use client";

import { useEffect, useState } from "react";
import { Mail } from "lucide-react";
import toast from "react-hot-toast";
import SettingsSectionTitle from "../SettingsSectionTitle";
import { useMailoutStore } from "../../stores/useMailoutStore";
import "../../../styles/booking/booking.css";
import "../../../styles/booking/mailout.css";

// IMAP servers of common providers, picked from the address's domain. Every
// provider here needs an app password (not the normal login password) once
// two-factor login is on — `help` links to where one is created.
const PRESETS = [
  {
    domains: ["gmail.com", "googlemail.com"],
    host: "imap.gmail.com",
    smtp: "smtp.gmail.com",
    help: "https://myaccount.google.com/apppasswords",
  },
  {
    domains: ["icloud.com", "me.com", "mac.com"],
    host: "imap.mail.me.com",
    smtp: "smtp.mail.me.com",
    smtpPort: 587,
    help: "https://account.apple.com",
  },
  {
    domains: ["gmx.ch", "gmx.de", "gmx.net", "gmx.at"],
    host: "imap.gmx.net",
    smtp: "mail.gmx.net",
  },
  { domains: ["web.de"], host: "imap.web.de", smtp: "smtp.web.de" },
  {
    domains: ["bluewin.ch"],
    host: "imaps.bluewin.ch",
    smtp: "smtpauths.bluewin.ch",
  },
  {
    domains: ["outlook.com", "hotmail.com", "hotmail.de", "live.com"],
    host: "outlook.office365.com",
    smtp: "smtp.office365.com",
    smtpPort: 587,
    // Microsoft no longer accepts passwords from third-party apps for
    // personal accounts (OAuth only).
    warning:
      "Outlook/Hotmail-Konten lassen sich über IMAP mit Passwort meist nicht mehr verbinden (Microsoft erlaubt nur noch OAuth).",
  },
  {
    domains: ["yahoo.com", "yahoo.de"],
    host: "imap.mail.yahoo.com",
    smtp: "smtp.mail.yahoo.com",
  },
];

const presetFor = (email) => {
  const domain = String(email).split("@")[1]?.toLowerCase();
  return PRESETS.find((p) => p.domains.includes(domain)) || null;
};

const EMPTY_FORM = {
  email: "",
  from_name: "",
  imap_host: "",
  imap_port: 993,
  smtp_host: "",
  smtp_port: 465,
  username: "",
  password: "",
};

// Einstellungen › Mail-Konto (Booking, admins): connect the user's own mailbox, so Neues Mailout can
// put its drafts into its Entwürfe folder.
export default function MailAccount() {
  // *** VARIABLES ***
  const account = useMailoutStore((state) => state.account);
  const accountLoaded = useMailoutStore((state) => state.accountLoaded);
  const ensureAccount = useMailoutStore((state) => state.ensureAccount);
  const saveAccount = useMailoutStore((state) => state.saveAccount);
  const disconnectAccount = useMailoutStore((state) => state.disconnectAccount);
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [busy, setBusy] = useState(false);
  const preset = presetFor(form.email);

  // *** FUNCTIONS/HANDLERS ***
  useEffect(() => {
    ensureAccount().catch((error) => toast.error(error.message));
  }, [ensureAccount]);

  const startEditing = () => {
    setForm(
      account
        ? {
            email: account.email,
            from_name: account.from_name || "",
            imap_host: account.imap_host,
            imap_port: account.imap_port,
            // Not set yet: suggest the provider's, else the IMAP host.
            smtp_host:
              account.smtp_host ||
              presetFor(account.email)?.smtp ||
              account.imap_host,
            smtp_port:
              account.smtp_port || presetFor(account.email)?.smtpPort || 465,
            username: account.username,
            password: "",
          }
        : EMPTY_FORM,
    );
    setEditing(true);
  };

  const setField = (key, value) =>
    setForm((prev) => {
      const next = { ...prev, [key]: value };
      // Fill the server from a known provider while it is still untouched.
      if (key === "email") {
        const p = presetFor(value);
        const prevPreset = presetFor(prev.email);
        if (p && (!prev.imap_host || prev.imap_host === prevPreset?.host)) {
          next.imap_host = p.host;
        }
        if (
          p?.smtp &&
          (!prev.smtp_host || prev.smtp_host === prevPreset?.smtp)
        ) {
          next.smtp_host = p.smtp;
          next.smtp_port = p.smtpPort || 465;
        }
      }
      return next;
    });

  const handleSubmit = async (event) => {
    event.preventDefault();
    setBusy(true);
    try {
      const saved = await saveAccount({
        ...form,
        imap_port: Number(form.imap_port) || 993,
        smtp_port: Number(form.smtp_port) || 465,
        imap_secure: true,
      });
      toast.success(`Verbunden — Entwürfe landen in „${saved.drafts_folder}“`);
      setEditing(false);
    } catch (error) {
      toast.error(error.message);
    } finally {
      setBusy(false);
    }
  };

  const handleDisconnect = async () => {
    if (!window.confirm("Mail-Konto trennen? Das Passwort wird gelöscht.")) {
      return;
    }
    try {
      await disconnectAccount();
      toast.success("Mail-Konto getrennt");
    } catch (error) {
      toast.error(error.message);
    }
  };

  return (
    <section className="settings-section mailout-account">
      <SettingsSectionTitle icon={Mail} color={7}>
        Mail-Konto
      </SettingsSectionTitle>

      {!accountLoaded && <p className="booking-muted">Wird geladen…</p>}

      {accountLoaded && !editing && account && (
        <div className="mailout-account-status">
          <p>
            Verbunden mit <strong>{account.email}</strong>
            {account.from_name && <> ({account.from_name})</>} — Entwürfe landen
            im Ordner „{account.drafts_folder}“.{" "}
            {account.smtp_host
              ? `Senden über ${account.smtp_host}.`
              : "Senden ist noch nicht eingerichtet — unter „Ändern“ den SMTP-Server ergänzen."}
          </p>
          <div className="mailout-actions">
            <button type="button" className="secondary" onClick={startEditing}>
              Ändern
            </button>
            <button
              type="button"
              className="secondary"
              onClick={handleDisconnect}
            >
              Trennen
            </button>
          </div>
        </div>
      )}

      {accountLoaded && !editing && !account && (
        <div className="mailout-account-status">
          <p className="booking-muted">
            Noch kein Mail-Konto verbunden. Die App legt die Mails eines
            Mailouts als Entwürfe in deinem Postfach ab — gesendet wird nichts,
            das machst du selbst aus deinem Mailprogramm.
          </p>
          <div className="mailout-actions">
            <button type="button" className="secondary" onClick={startEditing}>
              Mail-Konto verbinden
            </button>
          </div>
        </div>
      )}

      {editing && (
        <form className="mailout-account-form" onSubmit={handleSubmit}>
          <div className="mailout-form-grid">
            <div>
              <label htmlFor="mailout-email">E-Mail-Adresse</label>
              <input
                id="mailout-email"
                type="email"
                required
                autoComplete="email"
                value={form.email}
                onChange={(e) => setField("email", e.target.value)}
              />
            </div>
            <div>
              <label htmlFor="mailout-from-name">Absendername</label>
              <input
                id="mailout-from-name"
                placeholder="optional"
                value={form.from_name}
                onChange={(e) => setField("from_name", e.target.value)}
              />
            </div>
            <div>
              <label htmlFor="mailout-host">IMAP-Server</label>
              <input
                id="mailout-host"
                required
                placeholder="z.B. imap.gmail.com"
                value={form.imap_host}
                onChange={(e) => setField("imap_host", e.target.value)}
              />
            </div>
            <div>
              <label htmlFor="mailout-port">Port</label>
              <input
                id="mailout-port"
                type="number"
                min="1"
                max="65535"
                value={form.imap_port}
                onChange={(e) => setField("imap_port", e.target.value)}
              />
            </div>
            <div>
              <label htmlFor="mailout-smtp-host">SMTP-Server (Senden)</label>
              <input
                id="mailout-smtp-host"
                placeholder="leer = nur Entwürfe"
                value={form.smtp_host}
                onChange={(e) => setField("smtp_host", e.target.value)}
              />
            </div>
            <div>
              <label htmlFor="mailout-smtp-port">SMTP-Port</label>
              <input
                id="mailout-smtp-port"
                type="number"
                min="1"
                max="65535"
                value={form.smtp_port}
                onChange={(e) => setField("smtp_port", e.target.value)}
              />
            </div>
            <div>
              <label htmlFor="mailout-username">Benutzername</label>
              <input
                id="mailout-username"
                placeholder="leer = E-Mail-Adresse"
                autoComplete="username"
                value={form.username}
                onChange={(e) => setField("username", e.target.value)}
              />
            </div>
            <div>
              <label htmlFor="mailout-password">App-Passwort</label>
              <input
                id="mailout-password"
                type="password"
                autoComplete="current-password"
                required={!account}
                placeholder={account ? "unverändert lassen" : ""}
                value={form.password}
                onChange={(e) => setField("password", e.target.value)}
              />
            </div>
          </div>
          {preset?.warning && (
            <p className="mailout-warning">{preset.warning}</p>
          )}
          <p className="booking-muted mailout-hint">
            Verwende ein App-Passwort (bei aktivierter Zwei-Faktor-Anmeldung
            Pflicht)
            {preset?.help && (
              <>
                {" "}
                —{" "}
                <a href={preset.help} target="_blank" rel="noreferrer">
                  hier erstellen
                </a>
              </>
            )}
            . Die App meldet sich nur an, um Entwürfe abzulegen; das Passwort
            wird verschlüsselt gespeichert.
          </p>
          <div className="mailout-actions">
            <button type="submit" className="secondary" disabled={busy}>
              {busy ? "Verbinde…" : "Verbinden"}
            </button>
            <button
              type="button"
              className="secondary"
              disabled={busy}
              onClick={() => setEditing(false)}
            >
              Abbrechen
            </button>
          </div>
        </form>
      )}
    </section>
  );
}

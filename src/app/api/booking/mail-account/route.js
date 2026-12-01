import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/db/supabase-server";
import { jsonError } from "@/lib/bookingApi";
import {
  decryptSecret,
  encryptSecret,
  verifyMailbox,
  verifySmtp,
} from "@/lib/mailbox";

// Booking › Mailout: the signed-in user's own mailbox connection (IMAP).
// The password never leaves the server: it is checked against the mail
// server, encrypted, stored — and never returned.

export const runtime = "nodejs";

const PUBLIC_COLUMNS =
  "email, from_name, imap_host, imap_port, imap_secure, smtp_host, smtp_port, username, drafts_folder, updated_at";

async function accountContext() {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user)
    return { error: jsonError(401, "UNAUTHORIZED", "Nicht angemeldet") };
  return { user, db: supabase.schema("protokoll_app") };
}

// GET /api/booking/mail-account → { account | null }
export async function GET() {
  try {
    const ctx = await accountContext();
    if (ctx.error) return ctx.error;
    const { data, error } = await ctx.db
      .from("booking_mail_accounts")
      .select(PUBLIC_COLUMNS)
      .eq("user_id", ctx.user.id)
      .maybeSingle();
    if (error) throw error;
    return NextResponse.json({ account: data });
  } catch (error) {
    return jsonError(500, "FETCH_ERROR", error.message);
  }
}

// PUT /api/booking/mail-account — { email, from_name?, imap_host, imap_port,
// imap_secure, smtp_host?, smtp_port?, username?, password? }. With an
// SMTP server, Mailout can also send right away (checked before saving). Without a password the stored one is
// kept (e.g. only the Absendername changed). Logs in before saving.
export async function PUT(request) {
  try {
    const ctx = await accountContext();
    if (ctx.error) return ctx.error;
    const body = await request.json();

    const text = (value) => (typeof value === "string" ? value.trim() : "");
    const email = text(body.email);
    const imapHost = text(body.imap_host);
    const port = Number(body.imap_port) || 993;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return jsonError(400, "VALIDATION_ERROR", "Ungültige E-Mail-Adresse");
    }
    if (!/^[a-z0-9.-]+$/i.test(imapHost)) {
      return jsonError(400, "VALIDATION_ERROR", "Ungültiger IMAP-Server");
    }
    if (port < 1 || port > 65535) {
      return jsonError(400, "VALIDATION_ERROR", "Ungültiger Port");
    }
    const smtpHost = text(body.smtp_host);
    const smtpPort = Number(body.smtp_port) || 465;
    if (smtpHost && !/^[a-z0-9.-]+$/i.test(smtpHost)) {
      return jsonError(400, "VALIDATION_ERROR", "Ungültiger SMTP-Server");
    }
    if (smtpPort < 1 || smtpPort > 65535) {
      return jsonError(400, "VALIDATION_ERROR", "Ungültiger SMTP-Port");
    }

    let password = typeof body.password === "string" ? body.password : "";
    let storedEnc = null;
    if (!password) {
      const { data } = await ctx.db
        .from("booking_mail_accounts")
        .select("password_enc")
        .eq("user_id", ctx.user.id)
        .maybeSingle();
      if (!data) {
        return jsonError(400, "VALIDATION_ERROR", "Passwort fehlt");
      }
      storedEnc = data.password_enc;
      password = decryptSecret(storedEnc);
    }

    const config = {
      email,
      imap_host: imapHost,
      imap_port: port,
      imap_secure: body.imap_secure !== false,
      username: text(body.username) || email,
      password,
      smtp_host: smtpHost || null,
      smtp_port: smtpHost ? smtpPort : null,
    };
    let draftsFolder;
    try {
      draftsFolder = await verifyMailbox(config);
    } catch (error) {
      return jsonError(400, "MAILBOX_ERROR", error.message);
    }
    if (config.smtp_host) {
      try {
        await verifySmtp(config);
      } catch (error) {
        return jsonError(400, "MAILBOX_ERROR", error.message);
      }
    }

    const { data, error } = await ctx.db
      .from("booking_mail_accounts")
      .upsert({
        user_id: ctx.user.id,
        email: config.email,
        from_name: text(body.from_name) || null,
        imap_host: config.imap_host,
        imap_port: config.imap_port,
        imap_secure: config.imap_secure,
        smtp_host: config.smtp_host,
        smtp_port: config.smtp_port,
        username: config.username,
        password_enc: storedEnc || encryptSecret(password),
        drafts_folder: draftsFolder,
      })
      .select(PUBLIC_COLUMNS)
      .single();
    if (error) throw error;
    return NextResponse.json({ account: data });
  } catch (error) {
    return jsonError(500, "SAVE_ERROR", error.message);
  }
}

// DELETE /api/booking/mail-account — disconnect (forgets the password).
export async function DELETE() {
  try {
    const ctx = await accountContext();
    if (ctx.error) return ctx.error;
    const { error } = await ctx.db
      .from("booking_mail_accounts")
      .delete()
      .eq("user_id", ctx.user.id);
    if (error) throw error;
    return new NextResponse(null, { status: 204 });
  } catch (error) {
    return jsonError(500, "DELETE_ERROR", error.message);
  }
}

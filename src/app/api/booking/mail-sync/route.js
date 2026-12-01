import { NextResponse } from "next/server";
import { bookingContext, jsonError } from "@/lib/bookingApi";
import { decryptSecret, scanMailbox } from "@/lib/mailbox";

// POST /api/booking/mail-sync — { project_id }. Booking › Auswahl, on every
// load (admins with a connected mailbox): for each venue that got a Mailout
// draft in this project, reads the mailbox back —
//   Sent folder: a mail to the venue → Angeschrieben (2+ → Nachgehakt),
//   inbox: a reply from the venue → Im Kontakt + Letzte Antwort.
// The Status only ever moves forward and never leaves Zusage / Absage.
// → { mail: [booking_venue_mail rows], projectVenues: [changed rows] }

export const runtime = "nodejs";
export const maxDuration = 60;

const RANK = {
  nicht_angeschrieben: 0,
  angeschrieben: 1,
  nachgehakt: 2,
  im_kontakt: 3,
};

// Calendar day in Switzerland (the app's "today" for contacted_on).
const swissDate = (date) =>
  new Date(date).toLocaleDateString("sv-SE", { timeZone: "Europe/Zurich" });

export async function POST(request) {
  try {
    const ctx = await bookingContext();
    if (ctx.error) return ctx.error;
    const { project_id: projectId } = await request.json();
    if (typeof projectId !== "string") {
      return jsonError(400, "VALIDATION_ERROR", "project_id fehlt");
    }

    const {
      data: { user },
    } = await ctx.supabase.auth.getUser();
    if (!user) return jsonError(401, "UNAUTHORIZED", "Nicht angemeldet");

    // RLS: admins only — a member simply gets no rows.
    const { data: rows, error: rowsError } = await ctx.db
      .from("booking_venue_mail")
      .select("*")
      .eq("project_id", projectId)
      .eq("workspace_id", ctx.workspaceId);
    if (rowsError) throw rowsError;
    if (!rows?.length)
      return NextResponse.json({ mail: [], projectVenues: [] });

    const { data: account, error: accountError } = await ctx.db
      .from("booking_mail_accounts")
      .select("*")
      .eq("user_id", user.id)
      .maybeSingle();
    if (accountError) throw accountError;
    if (!account) {
      return NextResponse.json({ mail: rows, projectVenues: [] });
    }

    const [venuesRes, statesRes] = await Promise.all([
      ctx.db
        .from("booking_venues")
        .select("id, contact_email")
        .in(
          "id",
          rows.map((r) => r.venue_id),
        ),
      ctx.db
        .from("booking_project_venues")
        .select("*")
        .eq("project_id", projectId),
    ]);
    if (venuesRes.error) throw venuesRes.error;
    if (statesRes.error) throw statesRes.error;
    const emailById = new Map(
      venuesRes.data.map((v) => [v.id, v.contact_email?.trim()]),
    );
    const stateById = new Map(statesRes.data.map((s) => [s.venue_id, s]));

    const targets = rows
      .filter((r) => emailById.get(r.venue_id))
      .map((r) => ({
        key: r.venue_id,
        address: emailById.get(r.venue_id),
        since: new Date(r.drafted_at),
        knownReplyAt: r.reply_at ? new Date(r.reply_at) : null,
      }));

    let found;
    try {
      found = await scanMailbox(
        { ...account, password: decryptSecret(account.password_enc) },
        targets,
      );
    } catch (error) {
      return jsonError(
        502,
        "MAILBOX_ERROR",
        `Mail-Konto nicht erreichbar: ${error.message}`,
      );
    }

    const now = new Date().toISOString();
    const mailUpdates = [];
    const statusUpdates = [];
    for (const row of rows) {
      const hit = found[row.venue_id];
      if (!hit) continue;
      const sent = hit.sent.sort((a, b) => a - b);
      const next = {
        ...row,
        sent_count: sent.length,
        sent_at: sent.length ? sent[sent.length - 1].toISOString() : null,
        synced_at: now,
      };
      if (hit.reply?.fresh) {
        next.reply_at = hit.reply.at.toISOString();
        next.reply_from = hit.reply.from || null;
        next.reply_subject = hit.reply.subject || null;
        next.reply_text = hit.reply.text || null;
      }
      mailUpdates.push(next);

      // Where the mailbox says this venue stands.
      let target = null;
      if (hit.reply) {
        target = { status: "im_kontakt", date: hit.reply.at };
      } else if (sent.length >= 2) {
        target = { status: "nachgehakt", date: sent[sent.length - 1] };
      } else if (sent.length === 1) {
        target = { status: "angeschrieben", date: sent[0] };
      }
      const current =
        stateById.get(row.venue_id)?.status || "nicht_angeschrieben";
      if (target && current in RANK && RANK[target.status] > RANK[current]) {
        statusUpdates.push({
          project_id: projectId,
          venue_id: row.venue_id,
          workspace_id: ctx.workspaceId,
          status: target.status,
          contacted_on: swissDate(target.date),
          updated_at: now,
        });
      }
    }

    let mail = rows;
    if (mailUpdates.length) {
      const { data, error } = await ctx.db
        .from("booking_venue_mail")
        .upsert(mailUpdates, { onConflict: "project_id,venue_id" })
        .select("*");
      if (error) throw error;
      const byId = new Map(data.map((r) => [r.venue_id, r]));
      mail = rows.map((r) => byId.get(r.venue_id) || r);
    }

    let projectVenues = [];
    if (statusUpdates.length) {
      const { data, error } = await ctx.db
        .from("booking_project_venues")
        .upsert(statusUpdates, { onConflict: "project_id,venue_id" })
        .select("*");
      if (error) throw error;
      projectVenues = data;
    }

    return NextResponse.json({ mail, projectVenues });
  } catch (error) {
    return jsonError(
      500,
      "SYNC_ERROR",
      error.message || "Postfach konnte nicht gelesen werden",
    );
  }
}

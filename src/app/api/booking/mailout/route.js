import { NextResponse } from "next/server";
import { bookingContext, jsonError } from "@/lib/bookingApi";
import { appendDrafts, decryptSecret, sendMails } from "@/lib/mailbox";
import {
  fieldValues,
  htmlToText,
  renderBody,
  renderSubject,
  sanitizeMailHtml,
} from "@/lib/mailout";

// POST /api/booking/mailout — { project_id, template_id, venue_ids, mode?,
// overrides? }. Booking › Auswahl › Neues Mailout: one personalised mail per
// venue from the user's connected mailbox —
//   mode "draft" (default): into the Drafts folder, nothing is sent;
//   mode "send": sent right away over SMTP (+ a copy into Gesendet).
// overrides: { [venueId]: { subject, body_html } } — that venue's mail as
// edited in the preview (fields still allowed; rendered for the venue).
// → { created | sent, skipped: [names without address], failed: [{ to, error }] }

export const runtime = "nodejs";
export const maxDuration = 300;

const MAX_VENUES = 200;

export async function POST(request) {
  try {
    const ctx = await bookingContext();
    if (ctx.error) return ctx.error;
    const body = await request.json();
    const venueIds = Array.isArray(body.venue_ids)
      ? [...new Set(body.venue_ids.filter((id) => typeof id === "string"))]
      : [];
    if (venueIds.length === 0) {
      return jsonError(400, "VALIDATION_ERROR", "Keine Venues gewählt");
    }
    if (venueIds.length > MAX_VENUES) {
      return jsonError(
        400,
        "VALIDATION_ERROR",
        `Höchstens ${MAX_VENUES} Venues pro Mailout`,
      );
    }

    const mode = body.mode === "send" ? "send" : "draft";
    const overrides =
      body.overrides && typeof body.overrides === "object"
        ? body.overrides
        : {};
    // Tracking starts a minute before, so this mailout's own mails count.
    const startedAt = new Date(Date.now() - 60000).toISOString();

    const {
      data: { user },
    } = await ctx.supabase.auth.getUser();
    if (!user) return jsonError(401, "UNAUTHORIZED", "Nicht angemeldet");

    // RLS: templates are admin-only, so a member gets nothing back here.
    const [templateRes, projectRes, venuesRes, accountRes] = await Promise.all([
      ctx.db
        .from("booking_mail_templates")
        .select("*")
        .eq("id", body.template_id)
        .eq("workspace_id", ctx.workspaceId)
        .maybeSingle(),
      ctx.db
        .from("booking_projects")
        .select("id, name")
        .eq("id", body.project_id)
        .eq("workspace_id", ctx.workspaceId)
        .maybeSingle(),
      ctx.db
        .from("booking_venues")
        .select(
          "id, name, city, country, contact_name, contact_email, contact_gender",
        )
        .in("id", venueIds)
        .eq("workspace_id", ctx.workspaceId),
      ctx.db
        .from("booking_mail_accounts")
        .select("*")
        .eq("user_id", user.id)
        .maybeSingle(),
    ]);
    for (const res of [templateRes, projectRes, venuesRes, accountRes]) {
      if (res.error) throw res.error;
    }
    const template = templateRes.data;
    const project = projectRes.data;
    const account = accountRes.data;
    if (!template) return jsonError(404, "NOT_FOUND", "Vorlage nicht gefunden");
    if (!project) return jsonError(404, "NOT_FOUND", "Projekt nicht gefunden");
    if (!account) {
      return jsonError(
        400,
        "NO_MAILBOX",
        "Kein Mail-Konto verbunden — unter Einstellungen › Mail-Konto verbinden",
      );
    }
    if (mode === "send" && !account.smtp_host) {
      return jsonError(
        400,
        "NO_SMTP",
        "Zum Senden fehlt der SMTP-Server — unter Einstellungen › Mail-Konto ergänzen",
      );
    }

    const skipped = [];
    const messages = [];
    for (const venue of venuesRes.data) {
      const to = venue.contact_email?.trim();
      if (!to) {
        skipped.push(venue.name);
        continue;
      }
      const values = fieldValues(venue, project);
      const own = overrides[venue.id];
      const subjectSource =
        typeof own?.subject === "string" ? own.subject : template.subject;
      const bodySource =
        typeof own?.body_html === "string"
          ? sanitizeMailHtml(own.body_html)
          : template.body_html;
      const html = renderBody(bodySource, values);
      messages.push({
        venueId: venue.id,
        to,
        subject: renderSubject(subjectSource, values),
        html,
        text: htmlToText(html),
      });
    }

    let result = {
      created: 0,
      sent: 0,
      failed: [],
      folder: account.drafts_folder,
    };
    if (messages.length > 0) {
      const config = {
        ...account,
        password: decryptSecret(account.password_enc),
      };
      try {
        result =
          mode === "send"
            ? await sendMails(config, messages)
            : await appendDrafts(config, messages);
      } catch (error) {
        return jsonError(
          502,
          "MAILBOX_ERROR",
          `Mail-Konto nicht erreichbar: ${error.message}`,
        );
      }
    }
    // Remember which venues got a mail (first time only): Booking › Auswahl
    // then follows them in Sent / inbox (see /api/booking/mail-sync).
    const failedTo = new Set(result.failed.map((f) => f.to));
    const drafted = messages
      .filter((m) => !failedTo.has(m.to))
      .map((m) => ({
        project_id: project.id,
        venue_id: m.venueId,
        workspace_id: ctx.workspaceId,
        drafted_at: startedAt,
      }));
    if (drafted.length) {
      const { error } = await ctx.db
        .from("booking_venue_mail")
        .upsert(drafted, {
          onConflict: "project_id,venue_id",
          ignoreDuplicates: true,
        });
      if (error) throw error;
    }

    return NextResponse.json({ ...result, mode, skipped });
  } catch (error) {
    return jsonError(
      500,
      "MAILOUT_ERROR",
      error.message || "Mailout fehlgeschlagen",
    );
  }
}

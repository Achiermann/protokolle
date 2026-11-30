import { createSupabaseAdminClient } from "@/db/supabase-admin";
import { NEW_VENUE_NAME } from "@/lib/bookingFields";

// GET /api/calendar/<token>.ics — iCal subscription of booking shows.
// No session: calendar apps can't log in, the secret token is the credential
// (see migration 0031). Reads with the service role, so visibility is
// enforced here: admins get every show of the workspace, members only the
// shows of projects they were added to. A token of someone who left the
// workspace serves nothing.
//
// Each show is an all-day event titled "[Workspace]show @ [Venue]".

const isAdminRole = (role) => role === "owner" || role === "admin";

// RFC 5545 text escaping and 75-octet line folding.
const escapeText = (value) =>
  String(value)
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\r?\n/g, "\\n");

const encoder = new TextEncoder();
function fold(line) {
  const out = [];
  let current = "";
  for (const char of line) {
    const limit = out.length === 0 ? 75 : 74; // continuation lines start with a space
    if (encoder.encode(current + char).length > limit) {
      out.push(current);
      current = char;
    } else {
      current += char;
    }
  }
  out.push(current);
  return out.join("\r\n ");
}

const icsDate = (iso) => iso.replace(/-/g, "");
const nextDay = (iso) => {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
};
const stamp = (ts) =>
  new Date(ts || Date.now())
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d+/, "");

const notFound = () => new Response("Not found", { status: 404 });

export async function GET(request, { params }) {
  const { token: raw } = await params;
  const token = String(raw || "").replace(/\.ics$/, "");
  if (!/^[0-9a-f]{48}$/.test(token)) return notFound();

  try {
    const db = createSupabaseAdminClient().schema("protokoll_app");

    const { data: feed } = await db
      .from("calendar_feeds")
      .select("user_id, workspace_id")
      .eq("token", token)
      .maybeSingle();
    if (!feed) return notFound();

    const [{ data: membership }, { data: workspace }] = await Promise.all([
      db
        .from("workspace_members")
        .select("role")
        .eq("workspace_id", feed.workspace_id)
        .eq("user_id", feed.user_id)
        .maybeSingle(),
      db
        .from("workspaces")
        .select("name")
        .eq("id", feed.workspace_id)
        .maybeSingle(),
    ]);
    if (!membership) return notFound();

    let showsQuery = db
      .from("booking_shows")
      .select(
        "id, show_date, label, event_name, updated_at, project_id, venue_id",
      )
      .eq("workspace_id", feed.workspace_id)
      .order("show_date", { ascending: true });

    if (!isAdminRole(membership.role)) {
      const { data: memberRows } = await db
        .from("booking_project_members")
        .select("project_id")
        .eq("workspace_id", feed.workspace_id)
        .eq("user_id", feed.user_id);
      const projectIds = (memberRows || []).map((r) => r.project_id);
      if (projectIds.length === 0) showsQuery = null;
      else showsQuery = showsQuery.in("project_id", projectIds);
    }

    const shows = showsQuery ? (await showsQuery).data || [] : [];
    const venueIds = [...new Set(shows.map((s) => s.venue_id).filter(Boolean))];
    const projectIds = [...new Set(shows.map((s) => s.project_id))];
    const [{ data: venues }, { data: projects }] = await Promise.all([
      venueIds.length
        ? db
            .from("booking_venues")
            .select("id, name, address, city")
            .in("id", venueIds)
        : { data: [] },
      projectIds.length
        ? db.from("booking_projects").select("id, name").in("id", projectIds)
        : { data: [] },
    ]);
    const venueById = new Map((venues || []).map((v) => [v.id, v]));
    const projectById = new Map((projects || []).map((p) => [p.id, p]));

    const workspaceName = workspace?.name || "";
    const calName = `${workspaceName} Shows`.trim();
    const lines = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//Protokolle//Booking Shows//DE",
      "CALSCALE:GREGORIAN",
      "METHOD:PUBLISH",
      `X-WR-CALNAME:${escapeText(calName)}`,
      "X-PUBLISHED-TTL:PT1H",
      "REFRESH-INTERVAL;VALUE=DURATION:PT1H",
    ];

    for (const show of shows) {
      const venue = venueById.get(show.venue_id);
      const venueName =
        venue?.name && venue.name !== NEW_VENUE_NAME
          ? venue.name
          : show.label || "Offen";
      const location = venue
        ? [
            venue.name !== NEW_VENUE_NAME ? venue.name : null,
            venue.address?.replace(/\r?\n/g, ", "),
            venue.address ? null : venue.city,
          ]
            .filter(Boolean)
            .join(", ")
        : "";
      const description = [
        projectById.get(show.project_id)?.name,
        show.event_name,
      ]
        .filter(Boolean)
        .join("\n");

      lines.push(
        "BEGIN:VEVENT",
        `UID:${show.id}@protokolle-booking`,
        `DTSTAMP:${stamp(show.updated_at)}`,
        `DTSTART;VALUE=DATE:${icsDate(show.show_date)}`,
        `DTEND;VALUE=DATE:${icsDate(nextDay(show.show_date))}`,
        `SUMMARY:${escapeText(`${workspaceName}show @ ${venueName}`)}`,
      );
      if (location) lines.push(`LOCATION:${escapeText(location)}`);
      if (description) lines.push(`DESCRIPTION:${escapeText(description)}`);
      lines.push("TRANSP:TRANSPARENT", "END:VEVENT");
    }
    lines.push("END:VCALENDAR");

    return new Response(lines.map(fold).join("\r\n") + "\r\n", {
      headers: {
        "Content-Type": "text/calendar; charset=utf-8",
        "Content-Disposition": 'inline; filename="shows.ics"',
        "Cache-Control": "private, max-age=300",
      },
    });
  } catch (error) {
    console.error("calendar feed", error);
    return new Response("Error", { status: 500 });
  }
}

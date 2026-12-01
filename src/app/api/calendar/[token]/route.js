import { createSupabaseAdminClient } from "@/db/supabase-admin";
import { NEW_VENUE_NAME } from "@/lib/bookingFields";

// GET /api/calendar/<token>.ics — iCal subscription, by the feed's kind:
//  - "shows": booking shows. Admins get every show of a workspace, members
//    only the shows of projects they were added to. Each show is titled
//    "[Workspace]gig @ [Venue]" and spans its schedule (default 20:00–21:00).
//  - "todos": the token owner's own ToDos that have a date (assignee = their
//    profile name, matched like the ToDo list: trimmed, case-insensitive).
//    One-hour events at 10:00 "[Titel] ([Workspace])"; done ones get a
//    leading "✓ ". ToDos without a date are left out.
// The feed's scope picks the workspaces: "workspace" = only the feed's own,
// "all" = every workspace the owner belongs to (role checked per workspace).
// No session: calendar apps can't log in, the secret token is the credential
// (see migrations 0031, 0039). Reads with the service role, so visibility is
// enforced here. A token of someone who left the workspace serves nothing.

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
const stamp = (ts) =>
  new Date(ts || Date.now())
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d+/, "");

// Same matching as the ToDo list: trimmed, case-insensitive.
const normalizeName = (name) => (name || "").trim().toLowerCase();

const notFound = () => new Response("Not found", { status: 404 });

export async function GET(request, { params }) {
  const { token: raw } = await params;
  const token = String(raw || "").replace(/\.ics$/, "");
  if (!/^[0-9a-f]{48}$/.test(token)) return notFound();

  try {
    const db = createSupabaseAdminClient().schema("protokoll_app");

    const { data: feed } = await db
      .from("calendar_feeds")
      .select("user_id, workspace_id, kind, scope")
      .eq("token", token)
      .maybeSingle();
    if (!feed) return notFound();

    const { data: memberships } = await db
      .from("workspace_members")
      .select("workspace_id, role")
      .eq("user_id", feed.user_id);
    // A token of someone who left the feed's workspace serves nothing.
    if (!(memberships || []).some((m) => m.workspace_id === feed.workspace_id))
      return notFound();

    const isAll = feed.scope === "all";
    const scoped = (memberships || []).filter(
      (m) => isAll || m.workspace_id === feed.workspace_id,
    );
    const { data: workspaceRows } = await db
      .from("workspaces")
      .select("id, name")
      .in(
        "id",
        scoped.map((m) => m.workspace_id),
      );
    const nameById = new Map((workspaceRows || []).map((w) => [w.id, w.name]));
    const workspaces = scoped.map((m) => ({
      id: m.workspace_id,
      role: m.role,
      name: nameById.get(m.workspace_id) || "",
    }));

    const isTodos = feed.kind === "todos";
    const label = isTodos ? "ToDos" : "Shows";
    const calName = isAll
      ? label
      : `${nameById.get(feed.workspace_id) || ""} ${label}`.trim();
    const lines = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      `PRODID:-//Protokolle//${isTodos ? "ToDos" : "Booking Shows"}//DE`,
      "CALSCALE:GREGORIAN",
      "METHOD:PUBLISH",
      `X-WR-CALNAME:${escapeText(calName)}`,
      "X-PUBLISHED-TTL:PT1H",
      "REFRESH-INTERVAL;VALUE=DURATION:PT1H",
    ];
    for (const workspace of workspaces) {
      lines.push(
        ...(isTodos
          ? await todoEvents(db, feed.user_id, workspace)
          : await showEvents(db, feed.user_id, workspace)),
      );
    }
    lines.push("END:VCALENDAR");

    return new Response(lines.map(fold).join("\r\n") + "\r\n", {
      headers: {
        "Content-Type": "text/calendar; charset=utf-8",
        "Content-Disposition": `inline; filename="${isTodos ? "todos" : "shows"}.ics"`,
        "Cache-Control": "private, max-age=300",
      },
    });
  } catch (error) {
    console.error("calendar feed", error);
    return new Response("Error", { status: 500 });
  }
}

// A show's time span from its schedule (Ablauf): from the first timed line
// to the last one plus an hour, read in list order; a time earlier than the
// one before it counts as after midnight. Without any time: 20:00–21:00.
// Floating local times (no TZ). Also returns the schedule as text lines.
const DEFAULT_SHOW_MINUTES = 20 * 60;
function showTimes(show) {
  const items = Array.isArray(show.schedule_items) ? show.schedule_items : [];
  const lines = items
    .filter((item) => item?.time || item?.text)
    .map((item) =>
      [item.time, (item.text || "").trim()].filter(Boolean).join(" "),
    );
  const minutes = [];
  let offset = 0;
  for (const item of items) {
    const match = /^(\d{1,2}):(\d{2})$/.exec(item?.time || "");
    if (!match) continue;
    let value = Number(match[1]) * 60 + Number(match[2]) + offset;
    if (minutes.length && value < minutes[minutes.length - 1]) {
      offset += 24 * 60;
      value += 24 * 60;
    }
    minutes.push(value);
  }
  const first = minutes.length ? minutes[0] : DEFAULT_SHOW_MINUTES;
  const last = minutes.length ? minutes[minutes.length - 1] : first;
  return {
    start: localStamp(show.show_date, first),
    end: localStamp(show.show_date, last + 60),
    lines,
  };
}

// "YYYYMMDDTHHMMSS" for a date plus minutes from its midnight (may roll over).
function localStamp(isoDate, minutesFromMidnight) {
  const d = new Date(`${isoDate}T00:00:00Z`);
  d.setUTCMinutes(minutesFromMidnight);
  return d.toISOString().slice(0, 19).replace(/[-:]/g, "");
}

// The booking shows of one workspace this user may see, as VEVENT lines.
async function showEvents(db, userId, workspace) {
  const { id: workspaceId, role, name: workspaceName } = workspace;
  let showsQuery = db
    .from("booking_shows")
    .select(
      "id, show_date, label, event_name, schedule_items, updated_at, project_id, venue_id",
    )
    .eq("workspace_id", workspaceId)
    .order("show_date", { ascending: true });

  if (!isAdminRole(role)) {
    const { data: memberRows } = await db
      .from("booking_project_members")
      .select("project_id")
      .eq("workspace_id", workspaceId)
      .eq("user_id", userId);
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

  const out = [];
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
    const { start, end, lines: scheduleLines } = showTimes(show);
    const description = [
      projectById.get(show.project_id)?.name,
      show.event_name,
      scheduleLines.length ? "" : null,
      ...scheduleLines,
    ]
      .filter((line) => line !== null && line !== undefined)
      .join("\n")
      .trim();

    out.push(
      "BEGIN:VEVENT",
      `UID:${show.id}@protokolle-booking`,
      `DTSTAMP:${stamp(show.updated_at)}`,
      `DTSTART:${start}`,
      `DTEND:${end}`,
      `SUMMARY:${escapeText(`${workspaceName}gig @ ${venueName}`)}`,
    );
    if (location) out.push(`LOCATION:${escapeText(location)}`);
    if (description) out.push(`DESCRIPTION:${escapeText(description)}`);
    out.push("TRANSP:TRANSPARENT", "END:VEVENT");
  }
  return out;
}

// The feed owner's ToDos with a date in one workspace, as VEVENT lines.
async function todoEvents(db, userId, workspace) {
  const { data: profile } = await db
    .from("profiles")
    .select("name, display_name")
    .eq("id", userId)
    .maybeSingle();
  const ownName = normalizeName(profile?.name || profile?.display_name);
  if (!ownName) return [];

  const { data: todos } = await db
    .from("todos")
    .select("id, title, assignee, topic, scheduled, done, updated_at")
    .eq("workspace_id", workspace.id)
    .not("scheduled", "is", null)
    .order("scheduled", { ascending: true });

  const out = [];
  for (const todo of todos || []) {
    if (normalizeName(todo.assignee) !== ownName) continue;
    out.push(
      "BEGIN:VEVENT",
      `UID:${todo.id}@protokolle-todo`,
      `DTSTAMP:${stamp(todo.updated_at)}`,
      // Floating local time (no TZ): 10:00–11:00 wherever the calendar is.
      `DTSTART:${icsDate(todo.scheduled)}T100000`,
      `DTEND:${icsDate(todo.scheduled)}T110000`,
      `SUMMARY:${escapeText(`${todo.done ? "✓ " : ""}${todo.title}${workspace.name ? ` (${workspace.name})` : ""}`)}`,
    );
    if (todo.topic) out.push(`DESCRIPTION:${escapeText(todo.topic)}`);
    out.push("TRANSP:TRANSPARENT", "END:VEVENT");
  }
  return out;
}

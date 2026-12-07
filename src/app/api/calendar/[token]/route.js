import { createSupabaseAdminClient } from "@/db/supabase-admin";
import { NEW_VENUE_NAME } from "@/lib/bookingFields";
import { getFoerderungen } from "@/data/foerderstellen";
import { filterByTerritories, fittingProjects } from "@/lib/foerderung";

// GET /api/calendar/<token>.ics — iCal subscription, by the feed's kind:
//  - "shows": booking shows. Admins get every show of a workspace, members
//    only the shows of projects they were added to. Each show is titled
//    "[Workspace]gig @ [Venue]" and spans its schedule (default 20:00–21:00).
//  - "todos": the token owner's own ToDos that have a date (assignee = their
//    profile name, matched like the ToDo list: trimmed, case-insensitive).
//    One-hour events at 10:00 "[Titel] ([Workspace])"; done ones get a
//    leading "✓ ". ToDos without a date are left out.
//  - "fristen": the Eingabefristen (data/foerderstellen) of the Förderstellen
//    in the workspaces' Territorien Schweiz plus the nationwide ones, as
//    all-day events. Scope "all" = the cantons of all the owner's workspaces
//    (a workspace without cantons = all of them, as in Finanzen). Programs
//    open all year have no date and are left out. In workspaces the owner
//    administers, the description lists the projects a deadline fits.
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
    const isFristen = feed.kind === "fristen";
    const label = isFristen ? "Eingabefristen" : isTodos ? "ToDos" : "Shows";
    const calName = isAll
      ? label
      : `${nameById.get(feed.workspace_id) || ""} ${label}`.trim();
    const lines = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      `PRODID:-//Protokolle//${isFristen ? "Eingabefristen" : isTodos ? "ToDos" : "Booking Shows"}//DE`,
      "CALSCALE:GREGORIAN",
      "METHOD:PUBLISH",
      `X-WR-CALNAME:${escapeText(calName)}`,
      "X-PUBLISHED-TTL:PT1H",
      "REFRESH-INTERVAL;VALUE=DURATION:PT1H",
    ];
    if (isFristen) {
      lines.push(...(await fristEvents(db, workspaces, isAll)));
    } else {
      for (const workspace of workspaces) {
        lines.push(
          ...(isTodos
            ? await todoEvents(db, feed.user_id, workspace)
            : await showEvents(db, feed.user_id, workspace)),
        );
      }
    }
    lines.push("END:VCALENDAR");

    return new Response(lines.map(fold).join("\r\n") + "\r\n", {
      headers: {
        "Content-Type": "text/calendar; charset=utf-8",
        "Content-Disposition": `inline; filename="${isFristen ? "eingabefristen" : isTodos ? "todos" : "shows"}.ics"`,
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

// "YYYY-MM-DD" in Swiss local time.
const swissToday = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Zurich" }).format(
    new Date(),
  );

const nextDay = (iso) => {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
};

// The Eingabefristen of these workspaces' cantons, one all-day event per
// program and date (a Frist shared by several workspaces comes once). Also
// the past year's, so a calendar keeps recent deadlines.
async function fristEvents(db, workspaces, isAll) {
  const today = swissToday();
  const yearAgo = `${Number(today.slice(0, 4)) - 1}${today.slice(4)}`;
  const ids = workspaces.map((w) => w.id);
  const adminIds = workspaces
    .filter((w) => isAdminRole(w.role))
    .map((w) => w.id);
  const [{ data: settings }, { data: timeline }, { data: booking }] =
    await Promise.all([
      ids.length
        ? db
            .from("finance_settings")
            .select("workspace_id, territories")
            .in("workspace_id", ids)
        : { data: [] },
      // Projects (for "Eignet sich für") only where the owner is admin —
      // Finanzen is admins only.
      adminIds.length
        ? db
            .from("projects")
            .select("id, workspace_id, name, kind, start_date, end_date")
            .in("workspace_id", adminIds)
        : { data: [] },
      adminIds.length
        ? db
            .from("booking_projects")
            .select("id, workspace_id, name, kind, start_date, end_date")
            .in("workspace_id", adminIds)
        : { data: [] },
    ]);
  const territoriesByWs = new Map(
    (settings || []).map((s) => [s.workspace_id, s.territories || []]),
  );
  const projects = [...(timeline || []), ...(booking || [])];

  // Past year's and upcoming dates of every program.
  const programs = new Map();
  for (const item of [...getFoerderungen(yearAgo), ...getFoerderungen(today)]) {
    const known = programs.get(item.id);
    const dates = new Set([
      ...(known?.eingabefristen || []),
      ...(item.eingabefristen || []),
    ]);
    programs.set(item.id, { ...item, eingabefristen: [...dates].sort() });
  }
  const all = [...programs.values()];

  // id:date → { item, date, fits: Map(projectKey → label) }
  const events = new Map();
  for (const workspace of workspaces) {
    const items = filterByTerritories(all, territoriesByWs.get(workspace.id));
    const own = projects.filter((p) => p.workspace_id === workspace.id);
    for (const item of items) {
      for (const date of item.eingabefristen) {
        const key = `${item.id}:${date}`;
        if (!events.has(key)) events.set(key, { item, date, fits: new Map() });
        if (date < today) continue;
        for (const project of fittingProjects(item, date, own, today)) {
          events
            .get(key)
            .fits.set(
              `${workspace.id}:${project.id}`,
              isAll && workspace.name
                ? `${project.name} (${workspace.name})`
                : project.name,
            );
        }
      }
    }
  }

  const out = [];
  const sorted = [...events.values()].sort((a, b) =>
    a.date.localeCompare(b.date),
  );
  for (const { item, date, fits } of sorted) {
    const description = [
      item.stadt || item.kanton || "Schweizweit",
      fits.size ? `Eignet sich für: ${[...fits.values()].join(", ")}` : null,
      item.source_url,
    ]
      .filter(Boolean)
      .join("\n");
    // A stable UID per program and date: the program's name, not its
    // position in the list, so adding a Förderstelle doesn't shuffle them.
    const uidBase = `${item.förderstelle}|${item.förderformat}`
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^A-Za-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .toLowerCase();
    out.push(
      "BEGIN:VEVENT",
      `UID:${uidBase}-${icsDate(date)}@protokolle-fristen`,
      `DTSTAMP:${stamp(`${item.verifiedAt || today}T00:00:00Z`)}`,
      `DTSTART;VALUE=DATE:${icsDate(date)}`,
      `DTEND;VALUE=DATE:${icsDate(nextDay(date))}`,
      `SUMMARY:${escapeText(`Eingabefrist ${item.förderstelle}: ${item.förderformat}`)}`,
      `DESCRIPTION:${escapeText(description)}`,
    );
    if (item.source_url) out.push(`URL:${item.source_url}`);
    out.push("TRANSP:TRANSPARENT", "END:VEVENT");
  }
  return out;
}

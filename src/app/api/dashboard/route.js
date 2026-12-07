import { NextResponse } from "next/server";
import { createSupabaseServerClient, getAuthUser } from "@/db/supabase-server";
import { getFoerderungen } from "@/data/foerderstellen";
import { filterByTerritories, fittingProjects } from "@/lib/foerderung";

// Dashboard (app switcher › d): one round trip across every workspace the
// user belongs to. Not scoped by the workspace cookie; RLS limits rows to the
// user's workspaces (content tables and booking mail: admins only).
//
//   todos    — the user's own open todos (assignee = profile name, same rule
//              as /api/todos/mine)
//   changelog — unread changelog comments (same rule as getUnseen in
//              useChangelogStore)
//   replies  — Booking › Auswahl replies from venues not yet taken note of
//   upcoming — own todos, Ziele and Traktanden scheduled today … today + 7,
//              and Eingabefristen in that span that one of the workspace's
//              projects fits (Finanzen › Eingabefristen › Eignet sich für)

const UPCOMING_DAYS = 7;
const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const normalizeName = (name) => (name || "").trim().toLowerCase();

// Calendar day in Switzerland, as YYYY-MM-DD (the app's "today").
const swissDate = (date) =>
  date.toLocaleDateString("sv-SE", { timeZone: "Europe/Zurich" });

const jsonError = (status, code, message) =>
  NextResponse.json({ error: { code, message } }, { status });

async function loadContext() {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await getAuthUser(supabase);
  return { db: supabase.schema("protokoll_app"), user };
}

// Aktuell › Eingabefristen: per workspace, the deadlines in today … until of
// its cantons' (and the nationwide) Förderstellen that at least one of its
// projects fits. Workspaces without Finanzen access bring no projects (RLS)
// and so no rows.
function upcomingDeadlines({ workspaces, settings, projects, today, until }) {
  const territoriesByWs = new Map(
    settings.map((s) => [s.workspace_id, s.territories || []]),
  );
  const programs = getFoerderungen(today);
  const rows = [];
  for (const ws of workspaces) {
    const own = projects.filter((p) => p.workspace_id === ws.id);
    if (own.length === 0) continue;
    const items = filterByTerritories(programs, territoriesByWs.get(ws.id));
    for (const item of items) {
      for (const date of item.eingabefristen || []) {
        if (date > until) continue;
        const fits = fittingProjects(item, date, own, today);
        if (fits.length === 0) continue;
        rows.push({
          kind: "eingabefrist",
          id: `${item.id}:${date}`,
          title: `Eingabefrist ${item.förderstelle}: ${item.förderformat} (für ${fits
            .map((p) => p.name)
            .join(", ")})`,
          date,
          workspace_id: ws.id,
        });
      }
    }
  }
  return rows;
}

// GET /api/dashboard
export async function GET() {
  try {
    const { db, user } = await loadContext();
    if (!user) return jsonError(401, "UNAUTHORIZED", "Nicht angemeldet");

    const today = swissDate(new Date());
    const until = swissDate(new Date(Date.now() + UPCOMING_DAYS * 864e5));

    // One parallel round: no membership pre-query — RLS already limits every
    // table to the user's workspaces (content and booking mail: admins), and
    // Vorgang / project / venue names come along as joins.
    const [
      profileRes,
      workspacesRes,
      todosRes,
      readersRes,
      seenRes,
      commentsRes,
      eventsRes,
      entriesRes,
      mailRes,
      settingsRes,
      timelineProjectsRes,
      bookingProjectsRes,
    ] = await Promise.all([
      db
        .from("profiles")
        .select("name, display_name")
        .eq("id", user.id)
        .maybeSingle(),
      db.from("workspaces").select("id, name"),
      db
        .from("todos")
        .select("id, workspace_id, title, assignee, scheduled, date_created")
        .eq("done", false),
      db
        .from("changelog_readers")
        .select("workspace_id, since")
        .eq("user_id", user.id),
      db
        .from("changelog_seen")
        .select("item_id, unread")
        .eq("user_id", user.id),
      db
        .from("changelog_comments")
        .select(
          "id, workspace_id, vorgang_id, created_by, body, created_at, vorgaenge(name)",
        )
        .order("created_at", { ascending: false }),
      db
        .from("events")
        .select("id, workspace_id, title, scheduled")
        .gte("scheduled", today)
        .lte("scheduled", until),
      db
        .from("entries")
        .select("id, workspace_id, item_title, topic, scheduled, content")
        .eq("archived", false)
        .gte("scheduled", today)
        .lte("scheduled", until),
      db
        .from("booking_venue_mail")
        .select(
          "project_id, venue_id, workspace_id, reply_at, reply_from, reply_subject, reply_text, reply_seen_at, booking_projects(name, end_date), booking_venues(name, city)",
        )
        .not("reply_at", "is", null),
      // For the Eingabefristen: each workspace's Territorien Schweiz and
      // projects (admins only, via RLS — like the Finanzen app itself).
      db.from("finance_settings").select("workspace_id, territories"),
      db
        .from("projects")
        .select("id, workspace_id, name, kind, start_date, end_date"),
      db
        .from("booking_projects")
        .select("id, workspace_id, name, kind, start_date, end_date"),
    ]);
    for (const res of [
      workspacesRes,
      todosRes,
      commentsRes,
      eventsRes,
      entriesRes,
    ]) {
      if (res.error) throw res.error;
    }
    const profile = profileRes.data;
    const ownName = normalizeName(profile?.name || profile?.display_name);

    const wsName = new Map(
      (workspacesRes.data || []).map((w) => [w.id, w.name]),
    );
    const withWs = (row) => ({
      ...row,
      workspace_name: wsName.get(row.workspace_id) || "",
    });

    // *** MEINE TODOS ***
    const todos = ownName
      ? (todosRes.data || [])
          .filter((t) => normalizeName(t.assignee) === ownName)
          .map(withWs)
      : [];

    // *** CHANGELOG ***
    const sinceByWs = new Map(
      (readersRes.data || []).map((r) => [r.workspace_id, Date.parse(r.since)]),
    );
    const seenIds = new Set();
    const unreadIds = new Set();
    for (const row of seenRes.data || []) {
      (row.unread ? unreadIds : seenIds).add(row.item_id);
    }
    const unreadComments = (commentsRes.data || []).filter((c) => {
      if (unreadIds.has(c.id)) return true;
      const since = sinceByWs.get(c.workspace_id);
      return (
        since != null &&
        c.created_by !== user.id &&
        Date.parse(c.created_at) > since &&
        !seenIds.has(c.id)
      );
    });
    const authorIds = [
      ...new Set(unreadComments.map((c) => c.created_by).filter(Boolean)),
    ];
    // Workspaces without a changelog baseline get one now (as the Changelog
    // view does on its first load): their older comments count as read —
    // which the filter above already did, lacking a `since`.
    const missingReaders = (workspacesRes.data || []).filter(
      (w) => !sinceByWs.has(w.id),
    );
    const [authorsRes] = await Promise.all([
      authorIds.length
        ? db.from("profiles").select("id, name, email").in("id", authorIds)
        : { data: [] },
      missingReaders.length
        ? db.from("changelog_readers").upsert(
            missingReaders.map((w) => ({
              user_id: user.id,
              workspace_id: w.id,
            })),
            { onConflict: "user_id,workspace_id", ignoreDuplicates: true },
          )
        : null,
    ]);
    const authorName = new Map(
      (authorsRes.data || []).map((p) => [
        p.id,
        p.name || (p.email ? p.email.split("@")[0] : null),
      ]),
    );
    const changelog = unreadComments.map(({ vorgaenge, ...c }) => ({
      ...withWs(c),
      vorgang_name: vorgaenge?.name || "",
      created_by_name: authorName.get(c.created_by) || "",
    }));

    // *** BOOKING REPLIES ***
    const unreadMail = (mailRes.data || []).filter(
      (r) =>
        !r.reply_seen_at ||
        Date.parse(r.reply_seen_at) < Date.parse(r.reply_at),
    );
    const replies = unreadMail
      .map(({ booking_projects: project, booking_venues: venue, ...r }) => ({
        ...withWs(r),
        project_name: project?.name || "",
        // Ended projects live under Projekte › Vergangen.
        project_past: Boolean(project?.end_date && project.end_date < today),
        venue_name: venue?.name || "",
        venue_city: venue?.city || "",
      }))
      .sort((a, b) => (a.reply_at < b.reply_at ? 1 : -1));

    // *** AKTUELL ***
    const upcoming = [
      ...todos
        .filter(
          (t) => t.scheduled && t.scheduled >= today && t.scheduled <= until,
        )
        .map((t) => ({
          kind: "todo",
          id: t.id,
          title: t.title,
          date: t.scheduled,
          workspace_id: t.workspace_id,
          workspace_name: t.workspace_name,
        })),
      ...(eventsRes.data || []).map((e) => ({
        kind: "ziel",
        id: e.id,
        title: e.title,
        date: e.scheduled,
        workspace_id: e.workspace_id,
        workspace_name: wsName.get(e.workspace_id) || "",
      })),
      ...(entriesRes.data || []).map((e) => ({
        kind: "traktandum",
        id: e.id,
        title: e.item_title,
        topic: e.topic,
        date: e.scheduled,
        // Where the Dashboard jump opens it: Alle Traktanden once it has
        // notes, Offene Traktanden before.
        has_content: Boolean(e.content),
        workspace_id: e.workspace_id,
        workspace_name: wsName.get(e.workspace_id) || "",
      })),
      ...upcomingDeadlines({
        workspaces: workspacesRes.data || [],
        settings: settingsRes.data || [],
        projects: [
          ...(timelineProjectsRes.data || []),
          ...(bookingProjectsRes.data || []),
        ],
        today,
        until,
      }).map((d) => ({
        ...d,
        workspace_name: wsName.get(d.workspace_id) || "",
      })),
    ].sort((a, b) => (a.date === b.date ? 0 : a.date < b.date ? -1 : 1));

    return NextResponse.json({
      todos,
      changelog,
      replies,
      upcoming,
      today,
      until,
    });
  } catch (error) {
    return jsonError(
      500,
      "FETCH_ERROR",
      error.message || "Dashboard konnte nicht geladen werden",
    );
  }
}

// POST /api/dashboard — mark a message as read:
//   { kind: "changelog", id, workspace_id }
//   { kind: "reply", project_id, venue_id }
export async function POST(request) {
  try {
    const { db, user } = await loadContext();
    if (!user) return jsonError(401, "UNAUTHORIZED", "Nicht angemeldet");
    const body = await request.json();

    if (body.kind === "changelog") {
      if (!UUID_RE.test(body.id) || !UUID_RE.test(body.workspace_id)) {
        return jsonError(400, "VALIDATION_ERROR", "id und workspace_id fehlen");
      }
      const { error } = await db.from("changelog_seen").upsert(
        {
          user_id: user.id,
          workspace_id: body.workspace_id,
          item_id: body.id,
          unread: false,
          seen_at: new Date().toISOString(),
        },
        { onConflict: "user_id,item_id" },
      );
      if (error) throw error;
      return new NextResponse(null, { status: 204 });
    }

    if (body.kind === "reply") {
      if (!UUID_RE.test(body.project_id) || !UUID_RE.test(body.venue_id)) {
        return jsonError(
          400,
          "VALIDATION_ERROR",
          "project_id und venue_id fehlen",
        );
      }
      const { error } = await db
        .from("booking_venue_mail")
        .update({ reply_seen_at: new Date().toISOString() })
        .eq("project_id", body.project_id)
        .eq("venue_id", body.venue_id);
      if (error) throw error;
      return new NextResponse(null, { status: 204 });
    }

    return jsonError(400, "VALIDATION_ERROR", "Unbekannte Art");
  } catch (error) {
    return jsonError(
      500,
      "UPDATE_ERROR",
      error.message || "Konnte nicht als gelesen markiert werden",
    );
  }
}

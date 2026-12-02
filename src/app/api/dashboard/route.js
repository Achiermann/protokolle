import { NextResponse } from "next/server";
import { createSupabaseServerClient, getAuthUser } from "@/db/supabase-server";

// Dashboard (app switcher › d): one round trip across every workspace the
// user belongs to. Not scoped by the workspace cookie; RLS limits rows to the
// user's workspaces (content tables and booking mail: admins only).
//
//   todos    — the user's own open todos (assignee = profile name, same rule
//              as /api/todos/mine)
//   changelog — unread changelog comments (same rule as getUnseen in
//              useChangelogStore)
//   replies  — Booking › Auswahl replies from venues not yet taken note of
//   upcoming — own todos, Ziele and Traktanden scheduled today … today + 7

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

// GET /api/dashboard
export async function GET() {
  try {
    const { db, user } = await loadContext();
    if (!user) return jsonError(401, "UNAUTHORIZED", "Nicht angemeldet");

    const [{ data: profile }, { data: memberships, error: memberError }] =
      await Promise.all([
        db
          .from("profiles")
          .select("name, display_name")
          .eq("id", user.id)
          .maybeSingle(),
        db
          .from("workspace_members")
          .select("workspace_id")
          .eq("user_id", user.id),
      ]);
    if (memberError) throw memberError;
    const workspaceIds = (memberships || []).map((m) => m.workspace_id);
    const empty = { todos: [], changelog: [], replies: [], upcoming: [] };
    if (workspaceIds.length === 0) return NextResponse.json(empty);
    const ownName = normalizeName(profile?.name || profile?.display_name);

    // Register a changelog baseline where there is none yet, as the
    // Changelog view does on its first load: older comments count as read.
    await db.from("changelog_readers").upsert(
      workspaceIds.map((id) => ({ user_id: user.id, workspace_id: id })),
      { onConflict: "user_id,workspace_id", ignoreDuplicates: true },
    );

    const today = swissDate(new Date());
    const until = swissDate(new Date(Date.now() + UPCOMING_DAYS * 864e5));

    const [
      workspacesRes,
      todosRes,
      readersRes,
      seenRes,
      commentsRes,
      eventsRes,
      entriesRes,
      mailRes,
    ] = await Promise.all([
      db.from("workspaces").select("id, name").in("id", workspaceIds),
      db
        .from("todos")
        .select(
          "id, workspace_id, entry_id, title, assignee, scheduled, date_created",
        )
        .in("workspace_id", workspaceIds)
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
        .select("id, workspace_id, vorgang_id, created_by, body, created_at")
        .in("workspace_id", workspaceIds)
        .order("created_at", { ascending: false }),
      db
        .from("events")
        .select("id, workspace_id, title, scheduled")
        .in("workspace_id", workspaceIds)
        .gte("scheduled", today)
        .lte("scheduled", until),
      db
        .from("entries")
        .select("id, workspace_id, item_title, topic, scheduled")
        .in("workspace_id", workspaceIds)
        .eq("archived", false)
        .gte("scheduled", today)
        .lte("scheduled", until),
      db
        .from("booking_venue_mail")
        .select(
          "project_id, venue_id, workspace_id, reply_at, reply_from, reply_subject, reply_text, reply_seen_at",
        )
        .in("workspace_id", workspaceIds)
        .not("reply_at", "is", null),
    ]);
    for (const res of [todosRes, commentsRes, eventsRes, entriesRes]) {
      if (res.error) throw res.error;
    }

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
    const vorgangIds = [
      ...new Set(unreadComments.map((c) => c.vorgang_id).filter(Boolean)),
    ];
    const authorIds = [
      ...new Set(unreadComments.map((c) => c.created_by).filter(Boolean)),
    ];
    const [vorgaengeRes, authorsRes] = await Promise.all([
      vorgangIds.length
        ? db.from("vorgaenge").select("id, name").in("id", vorgangIds)
        : { data: [] },
      authorIds.length
        ? db.from("profiles").select("id, name, email").in("id", authorIds)
        : { data: [] },
    ]);
    const vorgangName = new Map(
      (vorgaengeRes.data || []).map((v) => [v.id, v.name]),
    );
    const authorName = new Map(
      (authorsRes.data || []).map((p) => [
        p.id,
        p.name || (p.email ? p.email.split("@")[0] : null),
      ]),
    );
    const changelog = unreadComments.map((c) => ({
      ...withWs(c),
      vorgang_name: vorgangName.get(c.vorgang_id) || "",
      created_by_name: authorName.get(c.created_by) || "",
    }));

    // *** BOOKING REPLIES ***
    const unreadMail = (mailRes.data || []).filter(
      (r) =>
        !r.reply_seen_at ||
        Date.parse(r.reply_seen_at) < Date.parse(r.reply_at),
    );
    let replies = [];
    if (unreadMail.length) {
      const [projectsRes, venuesRes] = await Promise.all([
        db
          .from("booking_projects")
          .select("id, name, end_date")
          .in("id", [...new Set(unreadMail.map((r) => r.project_id))]),
        db
          .from("booking_venues")
          .select("id, name, city")
          .in("id", [...new Set(unreadMail.map((r) => r.venue_id))]),
      ]);
      const projectById = new Map(
        (projectsRes.data || []).map((p) => [p.id, p]),
      );
      const venueById = new Map((venuesRes.data || []).map((v) => [v.id, v]));
      replies = unreadMail
        .map((r) => ({
          ...withWs(r),
          project_name: projectById.get(r.project_id)?.name || "",
          // Ended projects live under Projekte › Vergangen.
          project_past: Boolean(
            projectById.get(r.project_id)?.end_date &&
              projectById.get(r.project_id).end_date < today,
          ),
          venue_name: venueById.get(r.venue_id)?.name || "",
          venue_city: venueById.get(r.venue_id)?.city || "",
        }))
        .sort((a, b) => (a.reply_at < b.reply_at ? 1 : -1));
    }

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
          workspace_name: t.workspace_name,
        })),
      ...(eventsRes.data || []).map((e) => ({
        kind: "ziel",
        id: e.id,
        title: e.title,
        date: e.scheduled,
        workspace_name: wsName.get(e.workspace_id) || "",
      })),
      ...(entriesRes.data || []).map((e) => ({
        kind: "traktandum",
        id: e.id,
        title: e.item_title,
        topic: e.topic,
        date: e.scheduled,
        workspace_name: wsName.get(e.workspace_id) || "",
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

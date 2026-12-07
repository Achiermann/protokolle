import { NextResponse } from "next/server";
import { createSupabaseServerClient, getAuthUser } from "@/db/supabase-server";

// Dashboard › Timeline: the Timeline's data across every workspace the user
// belongs to (not scoped by the workspace cookie; RLS limits the rows, as in
// /api/dashboard). Same shapes as the per-workspace routes the Timeline
// normally reads (/api/todos, /api/events, /api/entries, /api/projects,
// booking projects), each row with its `workspace_id`:
//
//   todos           — every dated todo (done ones too: shown struck through),
//                     with the topic of the traktandum it came from and
//                     `entry_has_content` (where a jump to that traktandum
//                     opens: Alle / Offene Traktanden)
//   events          — Ziele
//   entries         — dated, not archived traktanden
//   projects        — timeline projects
//   bookingProjects — booking projects with a Zeitraum
//   workspaces      — { id, name } for the "(Workspace)" suffix

const jsonError = (status, code, message) =>
  NextResponse.json({ error: { code, message } }, { status });

// GET /api/dashboard/timeline
export async function GET() {
  try {
    const supabase = await createSupabaseServerClient();
    const {
      data: { user },
    } = await getAuthUser(supabase);
    if (!user) return jsonError(401, "UNAUTHORIZED", "Nicht angemeldet");
    const db = supabase.schema("protokoll_app");

    const [
      workspacesRes,
      todosRes,
      eventsRes,
      entriesRes,
      projectsRes,
      bookingRes,
    ] = await Promise.all([
      db.from("workspaces").select("id, name"),
      db
        .from("todos")
        .select(
          "id, workspace_id, entry_id, title, assignee, topic, scheduled, done",
        )
        .not("scheduled", "is", null),
      db
        .from("events")
        .select("id, workspace_id, entry_id, title, scheduled")
        .not("scheduled", "is", null),
      db
        .from("entries")
        .select(
          "id, workspace_id, item_title, topic, scheduled, content, archived",
        )
        .eq("archived", false)
        .not("scheduled", "is", null),
      db
        .from("projects")
        .select(
          "id, workspace_id, name, kind, start_date, end_date, exclude_from_ledger",
        ),
      db
        .from("booking_projects")
        .select(
          "id, workspace_id, name, kind, start_date, end_date, exclude_from_ledger",
        )
        .not("start_date", "is", null)
        .not("end_date", "is", null),
    ]);
    for (const res of [
      workspacesRes,
      todosRes,
      eventsRes,
      entriesRes,
      projectsRes,
    ]) {
      if (res.error) throw res.error;
    }

    // Todos from a traktandum take its live topic (as /api/todos does) and
    // learn where a jump to it lands.
    const todos = todosRes.data || [];
    const entryIds = [...new Set(todos.map((t) => t.entry_id).filter(Boolean))];
    let entryMap = new Map();
    if (entryIds.length > 0) {
      const { data: linked } = await db
        .from("entries")
        .select("id, topic, content")
        .in("id", entryIds);
      entryMap = new Map((linked || []).map((e) => [e.id, e]));
    }

    return NextResponse.json({
      workspaces: workspacesRes.data || [],
      todos: todos.map((todo) => {
        const entry = entryMap.get(todo.entry_id);
        return {
          ...todo,
          topic: todo.topic ?? entry?.topic ?? null,
          entry_has_content: Boolean(entry?.content),
        };
      }),
      events: eventsRes.data || [],
      entries: entriesRes.data || [],
      projects: projectsRes.data || [],
      // Booking projects are admin-only (RLS); an error just leaves them out.
      bookingProjects: bookingRes.error ? [] : bookingRes.data || [],
    });
  } catch (error) {
    return jsonError(
      500,
      "FETCH_ERROR",
      error.message || "Timeline konnte nicht geladen werden",
    );
  }
}

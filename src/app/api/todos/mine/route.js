import { NextResponse } from "next/server";
import { createSupabaseServerClient, getAuthUser } from "@/db/supabase-server";

// "Meine ToDos": the signed-in user's own todos across every workspace they
// belong to. "Own" = assignee matches their profile name, trimmed and
// case-insensitive (same rule as the ToDo calendar feed). Not scoped by the
// workspace cookie; RLS (is_workspace_member) limits rows to the user's
// workspaces.

const normalizeName = (name) => (name || "").trim().toLowerCase();

const unauthorized = () =>
  NextResponse.json(
    { error: { code: "UNAUTHORIZED", message: "Nicht angemeldet" } },
    { status: 401 },
  );

async function loadContext() {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await getAuthUser(supabase);
  if (!user) return { supabase, user: null };
  const db = supabase.schema("protokoll_app");
  const { data: profile } = await db
    .from("profiles")
    .select("name, display_name")
    .eq("id", user.id)
    .maybeSingle();
  return {
    supabase,
    db,
    user,
    ownName: normalizeName(profile?.name || profile?.display_name),
  };
}

// GET /api/todos/mine
export async function GET() {
  try {
    const { db, user, ownName } = await loadContext();
    if (!user) return unauthorized();
    if (!ownName) return NextResponse.json({ items: [] });

    const { data: memberships, error: memberError } = await db
      .from("workspace_members")
      .select("workspace_id")
      .eq("user_id", user.id);
    if (memberError) throw memberError;
    const workspaceIds = (memberships || []).map((m) => m.workspace_id);
    if (workspaceIds.length === 0) return NextResponse.json({ items: [] });

    const [{ data: todos, error }, { data: workspaces }] = await Promise.all([
      db
        .from("todos")
        .select(
          "id, workspace_id, title, assignee, done, scheduled, date_created",
        )
        .in("workspace_id", workspaceIds)
        .order("date_created", { ascending: false }),
      db.from("workspaces").select("id, name").in("id", workspaceIds),
    ]);
    if (error) throw error;

    const nameById = new Map((workspaces || []).map((w) => [w.id, w.name]));
    const items = (todos || [])
      .filter((todo) => normalizeName(todo.assignee) === ownName)
      .map((todo) => ({
        ...todo,
        workspace_name: nameById.get(todo.workspace_id) || "",
      }));

    return NextResponse.json({ items });
  } catch (error) {
    return NextResponse.json(
      {
        error: {
          code: "FETCH_ERROR",
          message: error.message || "Failed to fetch todos",
        },
      },
      { status: 500 },
    );
  }
}

// PATCH /api/todos/mine — { id, done }: tick off one of your own todos in any
// of your workspaces. Only `done`; everything else is edited in the
// workspace's own ToDo list.
export async function PATCH(request) {
  try {
    const { db, user, ownName } = await loadContext();
    if (!user) return unauthorized();

    const body = await request.json();
    if (!body.id || typeof body.done !== "boolean") {
      return NextResponse.json(
        {
          error: { code: "VALIDATION_ERROR", message: "id and done required" },
        },
        { status: 400 },
      );
    }

    const { data: before } = await db
      .from("todos")
      .select("assignee")
      .eq("id", body.id)
      .maybeSingle();
    if (!before || normalizeName(before.assignee) !== ownName) {
      return NextResponse.json(
        { error: { code: "NOT_FOUND", message: "Todo not found" } },
        { status: 404 },
      );
    }

    const { data, error } = await db
      .from("todos")
      .update({ done: body.done, updated_at: new Date().toISOString() })
      .eq("id", body.id)
      .select(
        "id, workspace_id, title, assignee, done, scheduled, date_created",
      )
      .single();
    if (error || !data) throw error || new Error("Update failed");

    return NextResponse.json({ item: data });
  } catch (error) {
    return NextResponse.json(
      {
        error: {
          code: "UPDATE_ERROR",
          message: error.message || "Failed to update todo",
        },
      },
      { status: 500 },
    );
  }
}

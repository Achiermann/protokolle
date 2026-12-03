import { gzipSync, constants } from "node:zlib";
import { createSupabaseServerClient, getAuthUser } from "@/db/supabase-server";

export const runtime = "nodejs";
export const maxDuration = 60;

// GET /api/backup — downloads everything the signed-in user can read in all
// workspaces they belong to, as gzip-compressed JSON (.json.gz).
//
// Reads go through the user's own client, so RLS decides what is included —
// the same data the user sees in the app (members of a workspace get only
// their Booking projects). Secrets and per-user UI state are left out:
// calendar feed tokens, the mailbox password, changelog read markers.
//
// Layout (compact, since the keys aren't repeated per row):
//   { format, version, created_at, user, tables: { <name>: { columns, rows } } }

const PAGE_SIZE = 1000; // PostgREST max rows per request

// table → [select, order columns for stable paging, filter by workspace?]
const TABLES = {
  workspaces: ["*", ["id"], "id"],
  workspace_members: ["*", ["id"], "workspace_id"],
  workspace_invitations: ["*", ["id"], "workspace_id"],
  projects: ["*", ["id"], "workspace_id"],
  vorgaenge: ["*", ["id"], "workspace_id"],
  entries: ["*", ["id"], "workspace_id"],
  todos: ["*", ["id"], "workspace_id"],
  events: ["*", ["id"], "workspace_id"],
  changelog_comments: ["*", ["id"], "workspace_id"],
  changelog_reactions: [
    "*",
    ["comment_id", "user_id", "emoji"],
    "workspace_id",
  ],
  booking_projects: ["*", ["id"], "workspace_id"],
  booking_project_members: ["*", ["project_id", "user_id"], "workspace_id"],
  booking_project_venues: ["*", ["project_id", "venue_id"], "workspace_id"],
  booking_shows: ["*", ["id"], "workspace_id"],
  booking_venue_mail: ["*", ["project_id", "venue_id"], "workspace_id"],
  booking_venue_tags: ["*", ["id"], "workspace_id"],
  booking_venue_workspace: ["*", ["workspace_id", "venue_id"], "workspace_id"],
  booking_personas: ["*", ["id"], "workspace_id"],
  booking_mail_templates: ["*", ["id"], "workspace_id"],
  // Shared venue directory (no workspace column); RLS limits it to the
  // venues the user may see.
  booking_venues: ["*", ["id"], null],
  booking_mail_accounts: [
    "user_id, email, from_name, imap_host, imap_port, imap_secure, smtp_host, smtp_port, username, drafts_folder, created_at, updated_at",
    ["user_id"],
    null,
  ],
};

async function readAll(
  db,
  table,
  [select, order, workspaceColumn],
  workspaceIds,
) {
  const rows = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    let query = db.from(table).select(select);
    if (workspaceColumn) query = query.in(workspaceColumn, workspaceIds);
    for (const column of order) query = query.order(column);
    const { data, error } = await query.range(from, from + PAGE_SIZE - 1);
    if (error) throw new Error(`${table}: ${error.message}`);
    rows.push(...data);
    if (data.length < PAGE_SIZE) return rows;
  }
}

// Array of objects → { columns, rows } with one array per row.
function toColumnar(objects) {
  const columns = [...new Set(objects.flatMap((o) => Object.keys(o)))];
  return {
    columns,
    rows: objects.map((o) => columns.map((c) => o[c] ?? null)),
  };
}

export async function GET() {
  try {
    const supabase = await createSupabaseServerClient();
    const {
      data: { user },
    } = await getAuthUser(supabase);
    if (!user) {
      return Response.json(
        { error: { code: "UNAUTHORIZED", message: "Nicht angemeldet" } },
        { status: 401 },
      );
    }

    const db = supabase.schema("protokoll_app");
    const { data: memberships, error } = await db
      .from("workspace_members")
      .select("workspace_id")
      .eq("user_id", user.id);
    if (error) throw error;
    const workspaceIds = memberships.map((m) => m.workspace_id);

    const names = Object.keys(TABLES);
    const results = workspaceIds.length
      ? await Promise.all(
          names.map((t) => readAll(db, t, TABLES[t], workspaceIds)),
        )
      : names.map(() => []);
    const data = Object.fromEntries(names.map((t, i) => [t, results[i]]));

    // Names of everyone in these workspaces, so user ids stay readable.
    const memberIds = [
      ...new Set(data.workspace_members.map((m) => m.user_id)),
    ];
    const { data: profiles, error: profilesError } = memberIds.length
      ? await db
          .from("profiles")
          .select("id, email, name, display_name, created_at")
          .in("id", memberIds)
      : { data: [] };
    if (profilesError) throw profilesError;
    data.profiles = profiles;

    const now = new Date();
    const backup = {
      format: "protokolle-backup",
      version: 1,
      created_at: now.toISOString(),
      user: { id: user.id, email: user.email },
      tables: Object.fromEntries(
        Object.entries(data).map(([t, rows]) => [t, toColumnar(rows)]),
      ),
    };

    const body = gzipSync(JSON.stringify(backup), {
      level: constants.Z_BEST_COMPRESSION,
    });
    const filename = `protokolle-backup-${now.toISOString().slice(0, 10)}.json.gz`;

    return new Response(body, {
      headers: {
        "Content-Type": "application/gzip",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Content-Length": String(body.length),
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    console.error("[backup]", error);
    return Response.json(
      {
        error: {
          code: "SERVER_ERROR",
          message: "Backup konnte nicht erstellt werden",
        },
      },
      { status: 500 },
    );
  }
}

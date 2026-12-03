import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/db/supabase-admin";
import { isIsoDate } from "@/lib/bookingApi";
import { mergeVenue } from "@/lib/bookingVenues";
import { showTimes } from "@/lib/showTimes";

// GET /api/export/shows — every booking show (Konzert) of every workspace the
// export user belongs to, as JSON with all stored details: show fields,
// checklist, schedule (+ computed start/end), project (+ members), venue
// (shared facts + this workspace's status/notes/tags) and the venue's
// status in the project.
//
// For another app, no session: the secret is the credential.
//   Authorization: Bearer <SHOWS_API_TOKEN>      (preferred)
//   ?token=<SHOWS_API_TOKEN>                     (fallback, ends up in logs)
// Env: SHOWS_API_TOKEN (≥ 32 chars) and SHOWS_API_USER_ID (auth user id whose
// shows are served). Visibility as in the iCal feed: owner/admin of a
// workspace get all its shows, members only the shows of projects they were
// added to.
//
// Optional filters: ?from=YYYY-MM-DD&to=YYYY-MM-DD (show_date, inclusive),
// ?workspace=<workspace id>.

export const dynamic = "force-dynamic";

const isAdminRole = (role) => role === "owner" || role === "admin";

const error = (status, code, message) =>
  NextResponse.json({ error: { code, message } }, { status });

function authorized(request) {
  const expected = process.env.SHOWS_API_TOKEN || "";
  if (expected.length < 32) return false; // not configured → closed
  const header = request.headers.get("authorization") || "";
  const given = (
    /^Bearer\s+(.+)$/i.exec(header)?.[1] ||
    new URL(request.url).searchParams.get("token") ||
    ""
  ).trim();
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function GET(request) {
  if (!authorized(request)) return error(401, "UNAUTHORIZED", "Invalid token");
  const userId = process.env.SHOWS_API_USER_ID;
  if (!userId) return error(500, "NOT_CONFIGURED", "SHOWS_API_USER_ID missing");

  const params = new URL(request.url).searchParams;
  const from = params.get("from");
  const to = params.get("to");
  const onlyWorkspace = params.get("workspace");
  if ((from && !isIsoDate(from)) || (to && !isIsoDate(to))) {
    return error(400, "VALIDATION_ERROR", "from/to: YYYY-MM-DD");
  }

  try {
    const db = createSupabaseAdminClient().schema("protokoll_app");

    const { data: memberships, error: mErr } = await db
      .from("workspace_members")
      .select("workspace_id, role")
      .eq("user_id", userId);
    if (mErr) throw mErr;
    const scoped = (memberships || []).filter(
      (m) => !onlyWorkspace || m.workspace_id === onlyWorkspace,
    );
    const workspaceIds = scoped.map((m) => m.workspace_id);
    if (workspaceIds.length === 0) {
      return json({
        generated_at: new Date().toISOString(),
        count: 0,
        shows: [],
      });
    }

    const [{ data: workspaces }, { data: ownProjects }] = await Promise.all([
      db.from("workspaces").select("id, name").in("id", workspaceIds),
      db
        .from("booking_project_members")
        .select("project_id")
        .eq("user_id", userId)
        .in("workspace_id", workspaceIds),
    ]);
    const workspaceById = new Map((workspaces || []).map((w) => [w.id, w]));
    const memberProjectIds = new Set(
      (ownProjects || []).map((r) => r.project_id),
    );
    const roleByWorkspace = new Map(
      scoped.map((m) => [m.workspace_id, m.role]),
    );

    let showsQuery = db
      .from("booking_shows")
      .select("*")
      .in("workspace_id", workspaceIds)
      .order("show_date", { ascending: true });
    if (from) showsQuery = showsQuery.gte("show_date", from);
    if (to) showsQuery = showsQuery.lte("show_date", to);
    const { data: allShows, error: sErr } = await showsQuery;
    if (sErr) throw sErr;

    const shows = (allShows || []).filter(
      (s) =>
        isAdminRole(roleByWorkspace.get(s.workspace_id)) ||
        memberProjectIds.has(s.project_id),
    );

    const projectIds = [...new Set(shows.map((s) => s.project_id))];
    const venueIds = [...new Set(shows.map((s) => s.venue_id).filter(Boolean))];
    const none = { data: [] };
    const [projects, members, venues, ownVenues, projectVenues, tags] =
      await Promise.all([
        projectIds.length
          ? db.from("booking_projects").select("*").in("id", projectIds)
          : none,
        projectIds.length
          ? db
              .from("booking_project_members")
              .select("project_id, user_id")
              .in("project_id", projectIds)
          : none,
        venueIds.length
          ? db.from("booking_venues").select("*").in("id", venueIds)
          : none,
        venueIds.length
          ? db
              .from("booking_venue_workspace")
              .select("*")
              .in("venue_id", venueIds)
              .in("workspace_id", workspaceIds)
          : none,
        projectIds.length
          ? db
              .from("booking_project_venues")
              .select("*")
              .in("project_id", projectIds)
          : none,
        db
          .from("booking_venue_tags")
          .select("*")
          .in("workspace_id", workspaceIds),
      ]);
    for (const r of [projects, members, venues, ownVenues, projectVenues, tags])
      if (r.error) throw r.error;

    const memberUserIds = [
      ...new Set((members.data || []).map((m) => m.user_id)),
    ];
    const { data: profiles } = memberUserIds.length
      ? await db
          .from("profiles")
          .select("id, name, display_name, email")
          .in("id", memberUserIds)
      : none;
    const profileById = new Map((profiles || []).map((p) => [p.id, p]));

    const projectById = new Map((projects.data || []).map((p) => [p.id, p]));
    const membersByProject = new Map();
    for (const m of members.data || []) {
      const p = profileById.get(m.user_id);
      const list = membersByProject.get(m.project_id) || [];
      list.push({
        user_id: m.user_id,
        name: p?.name || p?.display_name || null,
        email: p?.email || null,
      });
      membersByProject.set(m.project_id, list);
    }
    const venueById = new Map((venues.data || []).map((v) => [v.id, v]));
    const ownVenue = new Map(
      (ownVenues.data || []).map((v) => [`${v.workspace_id}:${v.venue_id}`, v]),
    );
    const projectVenue = new Map(
      (projectVenues.data || []).map((v) => [
        `${v.project_id}:${v.venue_id}`,
        v,
      ]),
    );
    const tagById = new Map((tags.data || []).map((t) => [t.id, t]));

    const out = shows.map((show) => {
      const { start, end, lines } = showTimes(show);
      const rawVenue = venueById.get(show.venue_id);
      const venue = rawVenue
        ? mergeVenue(
            rawVenue,
            ownVenue.get(`${show.workspace_id}:${show.venue_id}`) || null,
          )
        : null;
      if (venue) {
        venue.tags = (venue.tag_ids || [])
          .map((id) => tagById.get(id))
          .filter(Boolean)
          .map((t) => ({ id: t.id, name: t.name, color: t.color }));
      }
      const project = projectById.get(show.project_id) || null;
      const workspace = workspaceById.get(show.workspace_id);
      const pv = projectVenue.get(`${show.project_id}:${show.venue_id}`);
      return {
        ...show,
        start,
        end,
        schedule_lines: lines,
        workspace: {
          id: show.workspace_id,
          name: workspace?.name || null,
          role: roleByWorkspace.get(show.workspace_id) || null,
        },
        project: project
          ? { ...project, members: membersByProject.get(project.id) || [] }
          : null,
        venue,
        project_venue: pv
          ? {
              status: pv.status,
              contacted_on: pv.contacted_on,
              feedback: pv.feedback,
              comment: pv.comment,
              updated_at: pv.updated_at,
            }
          : null,
      };
    });

    return json({
      generated_at: new Date().toISOString(),
      count: out.length,
      shows: out,
    });
  } catch (e) {
    console.error("shows export", e);
    return error(500, "EXPORT_ERROR", "Export failed");
  }
}

const json = (body) =>
  NextResponse.json(body, { headers: { "Cache-Control": "no-store" } });

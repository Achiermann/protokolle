import { mergeVenue } from "@/lib/bookingVenues";
import { sweepDueEntries } from "@/lib/posteingangSweep";
import { fetchAll } from "@/lib/fetchAll";

// Server-only loaders for the data a view needs at start. Shared by the API
// routes (client refetches) and the pages, which render the result straight
// into the HTML so the app shows content without a second request.

// All entries of the workspace, newest first, with the Posteingang sweep
// applied and `created_by_name` resolved. Returns { items, total }.
export async function loadEntries(supabase, workspaceId) {
  const { data, error, count } = await supabase
    .schema("protokoll_app")
    .from("entries")
    .select("*", { count: "exact" })
    .eq("workspace_id", workspaceId)
    .order("date_modified", { ascending: false });

  if (error) {
    throw error;
  }

  const entries = data || [];

  // Traktanden whose planned date has arrived move into the Posteingang.
  // Non-fatal: a failed sweep must not break the list.
  try {
    const moved = await sweepDueEntries(supabase, { workspaceId, entries });
    const movedById = new Map(moved.map((m) => [m.id, m]));
    for (const entry of entries) {
      const move = movedById.get(entry.id);
      if (!move) continue;
      entry.in_posteingang = true;
      entry.posteingang_position = move.position;
      entry.auto_posteingang_at = move.movedAt;
    }
  } catch (sweepError) {
    console.error("Posteingang sweep failed:", sweepError);
  }

  const creatorIds = [
    ...new Set(entries.map((e) => e.created_by).filter(Boolean)),
  ];

  if (creatorIds.length > 0) {
    const { data: profiles } = await supabase
      .schema("protokoll_app")
      .from("profiles")
      .select("id, name, email")
      .in("id", creatorIds);

    const profileMap = new Map((profiles || []).map((p) => [p.id, p]));
    for (const entry of entries) {
      const profile = profileMap.get(entry.created_by);
      entry.created_by_name =
        profile?.name || (profile?.email ? profile.email.split("@")[0] : null);
    }
  }

  return { items: entries, total: count || 0 };
}

// Everything the Booking app (b) shows: venues, booking projects, their shows
// and project members. RLS scopes it to what the caller may see.
export async function loadBooking(supabase, workspaceId) {
  const db = supabase.schema("protokoll_app");
  // RLS scopes every query: admins get the whole workspace (and every
  // venue — venues are shared by all workspaces), members only the projects
  // they were added to (and those projects' venues).
  const [venues, venueOwn, projects, shows, members, projectVenues, venueTags] =
    await Promise.all([
      // 1100+ venues: past PostgREST's 1000-row cap, so read in pages.
      fetchAll(() =>
        db
          .from("booking_venues")
          .select("*", { count: "exact" })
          .order("name", { ascending: true })
          .order("id", { ascending: true }),
      ),
      // This workspace's Status / Verlauf / Notizen / Relevant / Tags.
      fetchAll(() =>
        db
          .from("booking_venue_workspace")
          .select("*", { count: "exact" })
          .eq("workspace_id", workspaceId)
          .order("venue_id", { ascending: true }),
      ),
      db
        .from("booking_projects")
        .select("*")
        .eq("workspace_id", workspaceId)
        .order("created_at", { ascending: true }),
      db
        .from("booking_shows")
        .select("*")
        .eq("workspace_id", workspaceId)
        .order("show_date", { ascending: true }),
      db
        .from("booking_project_members")
        .select("project_id, user_id")
        .eq("workspace_id", workspaceId),
      // Booking › Auswahl: Status / Feedback / Kommentar per project × venue.
      db
        .from("booking_project_venues")
        .select("*")
        .eq("workspace_id", workspaceId),
      // Venues / Festivals › Tags (admins only, via RLS).
      db
        .from("booking_venue_tags")
        .select("*")
        .eq("workspace_id", workspaceId)
        .order("position", { ascending: true })
        .order("created_at", { ascending: true }),
    ]);

  const error =
    venues.error ||
    venueOwn.error ||
    projects.error ||
    shows.error ||
    members.error ||
    projectVenues.error ||
    venueTags.error;
  if (error) {
    throw error;
  }

  const ownByVenue = new Map((venueOwn.data || []).map((r) => [r.venue_id, r]));
  return {
    venues: (venues.data || []).map((v) => mergeVenue(v, ownByVenue.get(v.id))),
    projects: projects.data || [],
    shows: shows.data || [],
    projectMembers: members.data || [],
    projectVenues: projectVenues.data || [],
    venueTags: venueTags.data || [],
  };
}

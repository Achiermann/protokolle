import { NextResponse } from "next/server";
import { bookingContext, isIsoDate, jsonError } from "@/lib/bookingApi";
import { CHECKLIST_KEYS, NEW_VENUE_NAME } from "@/lib/bookingFields";

// POST /api/booking/shows — { project_id, show_date?, venue_id? } (admins
// only, via RLS). Creates a new gig inside a project from the gig footprint:
// every show field empty and the full checklist with empty values. Without
// venue_id it gets its own empty venue (so the venue fields are there to fill
// in); with venue_id (Booking › Auswahl "Zusage") it plays that existing
// venue. Returns { item, venue } — venue is null when an existing one was used.
export async function POST(request) {
  try {
    const ctx = await bookingContext();
    if (ctx.error) return ctx.error;
    const { project_id, show_date, venue_id } = await request.json();

    if (!project_id) {
      return jsonError(
        400,
        "VALIDATION_ERROR",
        "Ein Gig gehört in ein Projekt",
      );
    }
    if (show_date !== undefined && !isIsoDate(show_date)) {
      return jsonError(400, "VALIDATION_ERROR", "Datum (YYYY-MM-DD)");
    }

    const { data: project } = await ctx.db
      .from("booking_projects")
      .select("id")
      .eq("id", project_id)
      .eq("workspace_id", ctx.workspaceId)
      .maybeSingle();
    if (!project) {
      return jsonError(404, "NOT_FOUND", "Projekt nicht gefunden");
    }

    let venue = null;
    let venueId = null;
    if (venue_id !== undefined) {
      const { data: existing } = await ctx.db
        .from("booking_venues")
        .select("id")
        .eq("id", venue_id)
        .eq("workspace_id", ctx.workspaceId)
        .maybeSingle();
      if (!existing) {
        return jsonError(404, "NOT_FOUND", "Venue nicht gefunden");
      }
      venueId = existing.id;
    } else {
      const { data: created, error: venueError } = await ctx.db
        .from("booking_venues")
        .insert([{ workspace_id: ctx.workspaceId, name: NEW_VENUE_NAME }])
        .select("*")
        .single();
      if (venueError) throw venueError;
      venue = created;
      venueId = created.id;
    }

    const checklist = Object.fromEntries(CHECKLIST_KEYS.map((k) => [k, null]));
    const { data: show, error: showError } = await ctx.db
      .from("booking_shows")
      .insert([
        {
          workspace_id: ctx.workspaceId,
          project_id: project.id,
          venue_id: venueId,
          show_date: show_date || new Date().toISOString().slice(0, 10),
          checklist,
        },
      ])
      .select("*")
      .single();

    if (showError) {
      // Don't leave the fresh venue behind when the gig itself failed.
      if (venue)
        await ctx.db.from("booking_venues").delete().eq("id", venue.id);
      throw showError;
    }

    return NextResponse.json({ item: show, venue }, { status: 201 });
  } catch (error) {
    return jsonError(
      500,
      "CREATE_ERROR",
      error.message || "Gig konnte nicht erstellt werden",
    );
  }
}

import { NextResponse } from "next/server";
import { bookingContext, jsonError } from "@/lib/bookingApi";
import {
  loadOwnVenueFields,
  mergeVenue,
  saveOwnVenueFields,
  splitVenueUpdates,
} from "@/lib/bookingVenues";
import { validateVenueBody } from "../validate";

// PATCH /api/booking/venues/:id — edit a venue (admins only, via RLS). The
// venue is shared by every workspace and every show played there, so edits
// of its facts apply everywhere; Status / Verlauf / Notizen / Relevant / Tags
// are saved for the current workspace only.
export async function PATCH(request, { params }) {
  try {
    const { id } = await params;
    const ctx = await bookingContext();
    if (ctx.error) return ctx.error;
    const body = await request.json();

    const { updates, error } = validateVenueBody(body);
    if (error) return jsonError(400, "VALIDATION_ERROR", error);
    if (Object.keys(updates).length === 0) {
      return jsonError(400, "VALIDATION_ERROR", "Nichts zu speichern");
    }
    const { shared, own } = splitVenueUpdates(updates);

    const venues = ctx.db.from("booking_venues");
    const { data, error: dbError } = await (
      Object.keys(shared).length
        ? venues.update(shared).eq("id", id).select("*")
        : venues.select("*").eq("id", id)
    ).maybeSingle();

    if (dbError) throw dbError;
    if (!data) {
      return jsonError(403, "FORBIDDEN", "Keine Berechtigung");
    }
    const ownRow = Object.keys(own).length
      ? await saveOwnVenueFields(ctx.db, ctx.workspaceId, id, own)
      : await loadOwnVenueFields(ctx.db, ctx.workspaceId, id);
    return NextResponse.json({ item: mergeVenue(data, ownRow) });
  } catch (error) {
    return jsonError(
      500,
      "UPDATE_ERROR",
      error.message || "Speichern fehlgeschlagen",
    );
  }
}

// DELETE /api/booking/venues/:id — only a venue no gig uses any more: from
// the Venues / Festivals list, or the empty placeholder venue of a new gig
// after picking an existing one. The venue is gone for every workspace; a
// database trigger (migration 0050) also refuses while a gig or another
// workspace's Auswahl still uses it.
export async function DELETE(request, { params }) {
  try {
    const { id } = await params;
    const ctx = await bookingContext();
    if (ctx.error) return ctx.error;

    const { count, error: countError } = await ctx.db
      .from("booking_shows")
      .select("id", { count: "exact", head: true })
      .eq("venue_id", id);
    if (countError) throw countError;
    if (count > 0) {
      return jsonError(
        409,
        "IN_USE",
        "Venue wird noch von Shows verwendet — zuerst die Shows löschen oder einer anderen Venue zuweisen",
      );
    }

    const { data, error } = await ctx.db
      .from("booking_venues")
      .delete()
      .eq("id", id)
      .select("id");
    if (error?.code === "P0409") {
      return jsonError(409, "IN_USE", error.message);
    }
    if (error) throw error;
    if (!data?.length) {
      return jsonError(403, "FORBIDDEN", "Keine Berechtigung");
    }
    return new Response(null, { status: 204 });
  } catch (error) {
    return jsonError(
      500,
      "DELETE_ERROR",
      error.message || "Löschen fehlgeschlagen",
    );
  }
}

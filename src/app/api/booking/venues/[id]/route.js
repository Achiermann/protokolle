import { NextResponse } from "next/server";
import { bookingContext, jsonError, pickTextFields } from "@/lib/bookingApi";
import {
  VENUE_KINDS,
  VENUE_REGIONS,
  VENUE_TEXT_FIELDS,
} from "@/lib/bookingFields";

// PATCH /api/booking/venues/:id — edit a venue (admins only, via RLS). A venue
// is shared by every show played there, so edits apply to all of them.
export async function PATCH(request, { params }) {
  try {
    const { id } = await params;
    const ctx = await bookingContext();
    if (ctx.error) return ctx.error;
    const body = await request.json();

    const { updates, error } = pickTextFields(body, VENUE_TEXT_FIELDS);
    if (error) return jsonError(400, "VALIDATION_ERROR", error);
    if ("name" in updates && !updates.name) {
      return jsonError(400, "VALIDATION_ERROR", "Name darf nicht leer sein");
    }
    // relevant: true (Ja) / false (Nein) — the one non-text field.
    if ("relevant" in body) {
      if (typeof body.relevant !== "boolean") {
        return jsonError(400, "VALIDATION_ERROR", "relevant must be boolean");
      }
      updates.relevant = body.relevant;
    }
    // Geschlecht of the contact (Mailout › Anrede): M / W / D, or null.
    if ("contact_gender" in body) {
      if (![null, "M", "W", "D"].includes(body.contact_gender)) {
        return jsonError(400, "VALIDATION_ERROR", "Ungültiges Geschlecht");
      }
      updates.contact_gender = body.contact_gender;
    }
    if ("country" in updates) {
      updates.country = updates.country?.toUpperCase() || null;
      if (!/^[A-Z]{2}$/.test(updates.country || "")) {
        return jsonError(400, "VALIDATION_ERROR", "Ungültiges Land");
      }
    }
    if ("kind" in updates && !VENUE_KINDS.some((k) => k.key === updates.kind)) {
      return jsonError(400, "VALIDATION_ERROR", "Ungültige Art");
    }
    // Region (Kanton, Bundesland, …): one of the known values — of the new
    // country when it changes in the same request, else of any country.
    if ("canton" in updates && updates.canton !== null) {
      const allowed = updates.country
        ? VENUE_REGIONS[updates.country]?.values || []
        : Object.values(VENUE_REGIONS).flatMap((r) => r.values);
      if (!allowed.includes(updates.canton)) {
        return jsonError(400, "VALIDATION_ERROR", "Ungültige Region");
      }
    }
    if (Object.keys(updates).length === 0) {
      return jsonError(400, "VALIDATION_ERROR", "Nichts zu speichern");
    }

    const { data, error: dbError } = await ctx.db
      .from("booking_venues")
      .update(updates)
      .eq("id", id)
      .eq("workspace_id", ctx.workspaceId)
      .select("*")
      .maybeSingle();

    if (dbError) throw dbError;
    if (!data) {
      return jsonError(403, "FORBIDDEN", "Keine Berechtigung");
    }
    return NextResponse.json({ item: data });
  } catch (error) {
    return jsonError(
      500,
      "UPDATE_ERROR",
      error.message || "Speichern fehlgeschlagen",
    );
  }
}

// DELETE /api/booking/venues/:id — only a venue no gig uses any more (e.g.
// the empty placeholder venue of a new gig after picking an existing one).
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
      return jsonError(409, "IN_USE", "Venue wird noch von Gigs verwendet");
    }

    const { data, error } = await ctx.db
      .from("booking_venues")
      .delete()
      .eq("id", id)
      .eq("workspace_id", ctx.workspaceId)
      .select("id");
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

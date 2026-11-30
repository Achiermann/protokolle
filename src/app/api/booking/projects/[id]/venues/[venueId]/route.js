import { NextResponse } from "next/server";
import {
  bookingContext,
  isIsoDate,
  jsonError,
  pickTextFields,
} from "@/lib/bookingApi";

const STATUSES = [
  "nicht_angeschrieben",
  "angeschrieben",
  "nachgehakt",
  "im_kontakt",
  "zusage",
  "absage",
];

// PUT /api/booking/projects/:id/venues/:venueId —
// { status?, contacted_on?, feedback?, comment? } (admins only, via RLS).
// Booking › Auswahl state of one venue in one project; the row is created on
// the first save. contacted_on comes from the client (its local "today").
export async function PUT(request, { params }) {
  try {
    const { id, venueId } = await params;
    const ctx = await bookingContext();
    if (ctx.error) return ctx.error;
    const body = await request.json();

    const picked = pickTextFields(body, ["feedback", "comment"]);
    if (picked.error) {
      return jsonError(400, "VALIDATION_ERROR", picked.error);
    }
    const updates = picked.updates;

    if ("status" in body) {
      if (!STATUSES.includes(body.status)) {
        return jsonError(400, "VALIDATION_ERROR", "Ungültiger Status");
      }
      updates.status = body.status;
    }
    if ("contacted_on" in body) {
      if (body.contacted_on !== null && !isIsoDate(body.contacted_on)) {
        return jsonError(400, "VALIDATION_ERROR", "Ungültiges Datum");
      }
      updates.contacted_on = body.contacted_on;
    }
    if (Object.keys(updates).length === 0) {
      return jsonError(400, "VALIDATION_ERROR", "Nichts zu speichern");
    }

    const { data, error } = await ctx.db
      .from("booking_project_venues")
      .upsert(
        {
          project_id: id,
          venue_id: venueId,
          workspace_id: ctx.workspaceId,
          ...updates,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "project_id,venue_id" },
      )
      .select("*")
      .maybeSingle();

    if (error) throw error;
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

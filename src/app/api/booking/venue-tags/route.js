import { NextResponse } from "next/server";
import { bookingContext, jsonError } from "@/lib/bookingApi";
import { validateTagBody } from "./validate";

// POST /api/booking/venue-tags — define a new colour tag for Venues /
// Festivals (admins only, via RLS). Name and colour are required.
export async function POST(request) {
  try {
    const ctx = await bookingContext();
    if (ctx.error) return ctx.error;
    const body = await request.json();

    const { updates, error } = validateTagBody(body);
    if (error) return jsonError(400, "VALIDATION_ERROR", error);
    if (!updates.name || !updates.color) {
      return jsonError(400, "VALIDATION_ERROR", "Name und Farbe fehlen");
    }

    const { data, error: dbError } = await ctx.db
      .from("booking_venue_tags")
      .insert([{ ...updates, workspace_id: ctx.workspaceId }])
      .select("*")
      .single();

    if (dbError) throw dbError;
    return NextResponse.json({ item: data }, { status: 201 });
  } catch (error) {
    return jsonError(
      500,
      "CREATE_ERROR",
      error.message || "Tag konnte nicht erstellt werden",
    );
  }
}

import { NextResponse } from "next/server";
import { bookingContext, jsonError } from "@/lib/bookingApi";
import { validateVenueBody } from "./validate";

// POST /api/booking/venues — create a venue or festival (admins only, via
// RLS) from the Venues / Festivals "+ Neu" card. Name, Land and Stadt are
// required; every other venue field is optional.
export async function POST(request) {
  try {
    const ctx = await bookingContext();
    if (ctx.error) return ctx.error;
    const body = await request.json();

    const { updates, error } = validateVenueBody(body);
    if (error) return jsonError(400, "VALIDATION_ERROR", error);
    if (!updates.name) {
      return jsonError(400, "VALIDATION_ERROR", "Name fehlt");
    }
    if (!updates.country) {
      return jsonError(400, "VALIDATION_ERROR", "Land fehlt");
    }
    if (!updates.city) {
      return jsonError(400, "VALIDATION_ERROR", "Stadt fehlt");
    }

    const { data, error: dbError } = await ctx.db
      .from("booking_venues")
      .insert([{ ...updates, workspace_id: ctx.workspaceId }])
      .select("*")
      .single();

    if (dbError) throw dbError;
    return NextResponse.json({ item: data }, { status: 201 });
  } catch (error) {
    return jsonError(
      500,
      "CREATE_ERROR",
      error.message || "Venue konnte nicht erstellt werden",
    );
  }
}

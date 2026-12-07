import { NextResponse } from "next/server";
import { bookingContext, jsonError, pickTextFields } from "@/lib/bookingApi";
import { PERSONA_TEXT_FIELDS } from "@/lib/bookingFields";
import { fetchAll } from "@/lib/fetchAll";
import { validatePersona } from "./validate";

// GET /api/booking/personas — every persona of the workspace (admins only,
// via RLS; others get an empty list).
export async function GET() {
  try {
    const ctx = await bookingContext();
    if (ctx.error) return ctx.error;

    // Several thousand: past PostgREST's 1000-row cap, read in pages (at once).
    const { data, error } = await fetchAll(() =>
      ctx.db
        .from("booking_personas")
        .select("*", { count: "exact" })
        .eq("workspace_id", ctx.workspaceId)
        .order("id", { ascending: true }),
    );
    if (error) throw error;
    return NextResponse.json({ items: data });
  } catch (error) {
    return jsonError(
      500,
      "FETCH_ERROR",
      error.message || "Personas konnten nicht geladen werden",
    );
  }
}

// POST /api/booking/personas — a new, hand-entered persona.
export async function POST(request) {
  try {
    const ctx = await bookingContext();
    if (ctx.error) return ctx.error;
    const body = await request.json();

    const { updates, error } = pickTextFields(body, PERSONA_TEXT_FIELDS);
    const invalid = error || validatePersona(updates);
    if (invalid) return jsonError(400, "VALIDATION_ERROR", invalid);

    const { data, error: dbError } = await ctx.db
      .from("booking_personas")
      .insert({ ...updates, workspace_id: ctx.workspaceId })
      .select("*")
      .single();
    if (dbError) throw dbError;
    return NextResponse.json({ item: data }, { status: 201 });
  } catch (error) {
    return jsonError(
      500,
      "CREATE_ERROR",
      error.message || "Anlegen fehlgeschlagen",
    );
  }
}

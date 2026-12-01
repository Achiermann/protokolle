import { NextResponse } from "next/server";
import { bookingContext, jsonError, pickTextFields } from "@/lib/bookingApi";
import { PERSONA_TEXT_FIELDS } from "@/lib/bookingFields";
import { validatePersona } from "./validate";

// PostgREST hands out at most 1000 rows per request; the persona list has
// several thousand, so it is read page by page.
const PAGE = 1000;

// GET /api/booking/personas — every persona of the workspace (admins only,
// via RLS; others get an empty list).
export async function GET() {
  try {
    const ctx = await bookingContext();
    if (ctx.error) return ctx.error;

    const items = [];
    for (let from = 0; ; from += PAGE) {
      const { data, error } = await ctx.db
        .from("booking_personas")
        .select("*")
        .eq("workspace_id", ctx.workspaceId)
        .order("id", { ascending: true })
        .range(from, from + PAGE - 1);
      if (error) throw error;
      items.push(...data);
      if (data.length < PAGE) break;
    }
    return NextResponse.json({ items });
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

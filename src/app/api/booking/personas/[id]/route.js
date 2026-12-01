import { NextResponse } from "next/server";
import { bookingContext, jsonError, pickTextFields } from "@/lib/bookingApi";
import { PERSONA_TEXT_FIELDS } from "@/lib/bookingFields";
import { validatePersona } from "../validate";

// PATCH /api/booking/personas/:id — edit a persona (admins only, via RLS).
export async function PATCH(request, { params }) {
  try {
    const { id } = await params;
    const ctx = await bookingContext();
    if (ctx.error) return ctx.error;
    const body = await request.json();

    const { updates, error } = pickTextFields(body, PERSONA_TEXT_FIELDS);
    const invalid = error || validatePersona(updates);
    if (invalid) return jsonError(400, "VALIDATION_ERROR", invalid);
    if (Object.keys(updates).length === 0) {
      return jsonError(400, "VALIDATION_ERROR", "Nichts zu speichern");
    }

    const { data, error: dbError } = await ctx.db
      .from("booking_personas")
      .update(updates)
      .eq("id", id)
      .eq("workspace_id", ctx.workspaceId)
      .select("*")
      .maybeSingle();
    if (dbError) throw dbError;
    if (!data) return jsonError(403, "FORBIDDEN", "Keine Berechtigung");
    return NextResponse.json({ item: data });
  } catch (error) {
    return jsonError(
      500,
      "UPDATE_ERROR",
      error.message || "Speichern fehlgeschlagen",
    );
  }
}

// DELETE /api/booking/personas/:id
export async function DELETE(request, { params }) {
  try {
    const { id } = await params;
    const ctx = await bookingContext();
    if (ctx.error) return ctx.error;

    const { data, error } = await ctx.db
      .from("booking_personas")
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

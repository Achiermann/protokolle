import { NextResponse } from "next/server";
import { bookingContext, jsonError } from "@/lib/bookingApi";
import { validateEntryBody } from "@/lib/financeApi";

// PATCH /api/finance/entries/:id — any Buchung fields.
export async function PATCH(request, { params }) {
  try {
    const { id } = await params;
    const ctx = await bookingContext();
    if (ctx.error) return ctx.error;
    const body = await request.json();
    const { updates, error } = validateEntryBody(body);
    if (error) return jsonError(400, "VALIDATION_ERROR", error);
    if (Object.keys(updates).length === 0) {
      return jsonError(400, "VALIDATION_ERROR", "Nichts zu speichern");
    }

    const { data, error: dbError } = await ctx.db
      .from("finance_entries")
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

// DELETE /api/finance/entries/:id
export async function DELETE(request, { params }) {
  try {
    const { id } = await params;
    const ctx = await bookingContext();
    if (ctx.error) return ctx.error;
    const { data, error } = await ctx.db
      .from("finance_entries")
      .delete()
      .eq("id", id)
      .eq("workspace_id", ctx.workspaceId)
      .select("id");
    if (error) throw error;
    if (!data?.length) return jsonError(403, "FORBIDDEN", "Keine Berechtigung");
    return new NextResponse(null, { status: 204 });
  } catch (error) {
    return jsonError(
      500,
      "DELETE_ERROR",
      error.message || "Löschen fehlgeschlagen",
    );
  }
}

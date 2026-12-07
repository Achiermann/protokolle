import { NextResponse } from "next/server";
import { bookingContext, jsonError } from "@/lib/bookingApi";
import { validateEntryBody } from "@/lib/financeApi";

// POST /api/finance/entries — { project_id, entry_date?, receipt_no?, … }
// (admins only, via RLS). A new Buchung starts as an Ausgabe of 0.
export async function POST(request) {
  try {
    const ctx = await bookingContext();
    if (ctx.error) return ctx.error;
    const body = await request.json();
    if (typeof body.project_id !== "string" || !body.project_id) {
      return jsonError(400, "VALIDATION_ERROR", "Projekt fehlt");
    }
    const { updates, error } = validateEntryBody(body);
    if (error) return jsonError(400, "VALIDATION_ERROR", error);

    const { data, error: dbError } = await ctx.db
      .from("finance_entries")
      .insert([
        {
          ...updates,
          workspace_id: ctx.workspaceId,
          project_id: body.project_id,
        },
      ])
      .select("*")
      .single();
    if (dbError) throw dbError;
    return NextResponse.json({ item: data }, { status: 201 });
  } catch (error) {
    return jsonError(
      500,
      "CREATE_ERROR",
      error.message || "Buchung konnte nicht erstellt werden",
    );
  }
}

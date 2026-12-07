import { NextResponse } from "next/server";
import { bookingContext, jsonError } from "@/lib/bookingApi";
import { toAmount } from "@/lib/financeApi";

// POST /api/finance/projects — { name, opening_balance? } (admins only, via
// RLS).
export async function POST(request) {
  try {
    const ctx = await bookingContext();
    if (ctx.error) return ctx.error;
    const body = await request.json();
    const name = typeof body.name === "string" ? body.name.trim() : "";
    if (!name) return jsonError(400, "VALIDATION_ERROR", "Name fehlt");
    const opening_balance =
      body.opening_balance == null ? 0 : toAmount(body.opening_balance);
    if (opening_balance === null) {
      return jsonError(400, "VALIDATION_ERROR", "Ungültiger Anfangsbestand");
    }

    const { data, error } = await ctx.db
      .from("finance_projects")
      .insert([{ workspace_id: ctx.workspaceId, name, opening_balance }])
      .select("*")
      .single();
    if (error) throw error;
    return NextResponse.json({ item: data }, { status: 201 });
  } catch (error) {
    return jsonError(
      500,
      "CREATE_ERROR",
      error.message || "Projekt konnte nicht erstellt werden",
    );
  }
}

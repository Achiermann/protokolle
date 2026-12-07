import { NextResponse } from "next/server";
import { bookingContext, jsonError } from "@/lib/bookingApi";
import { CURRENCIES } from "@/lib/financeApi";

// PATCH /api/finance/settings — { currency }: the display currency of
// Projektbuchhaltung › Übersicht for the whole workspace (migration 0058;
// admins only, via RLS). Amounts stay in CHF.
export async function PATCH(request) {
  try {
    const ctx = await bookingContext();
    if (ctx.error) return ctx.error;
    const body = await request.json();
    if (!CURRENCIES.includes(body.currency)) {
      return jsonError(400, "VALIDATION_ERROR", "Ungültige Währung");
    }

    const { data, error } = await ctx.db
      .from("finance_settings")
      .upsert(
        {
          workspace_id: ctx.workspaceId,
          currency: body.currency,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "workspace_id" },
      )
      .select("currency")
      .maybeSingle();
    if (error) throw error;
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

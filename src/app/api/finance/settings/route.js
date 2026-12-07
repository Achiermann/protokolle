import { NextResponse } from "next/server";
import { bookingContext, jsonError } from "@/lib/bookingApi";
import { CURRENCIES } from "@/lib/financeApi";
import { TERRITORIES } from "@/lib/foerderung";

// PATCH /api/finance/settings — { currency?, territories? } for the whole
// workspace (admins only, via RLS):
//   currency    — display currency of Projektbuchhaltung › Übersicht (0058);
//                 amounts stay in CHF
//   territories — Territorien Schweiz (0060): the cantons Förderbereiche and
//                 Eingabefristen show; [] = all
export async function PATCH(request) {
  try {
    const ctx = await bookingContext();
    if (ctx.error) return ctx.error;
    const body = await request.json();
    const row = {
      workspace_id: ctx.workspaceId,
      updated_at: new Date().toISOString(),
    };
    if ("currency" in body) {
      if (!CURRENCIES.includes(body.currency)) {
        return jsonError(400, "VALIDATION_ERROR", "Ungültige Währung");
      }
      row.currency = body.currency;
    }
    if ("territories" in body) {
      if (
        !Array.isArray(body.territories) ||
        !body.territories.every((t) => TERRITORIES.includes(t))
      ) {
        return jsonError(400, "VALIDATION_ERROR", "Ungültige Territorien");
      }
      // Stored in the fixed order, without duplicates.
      row.territories = TERRITORIES.filter((t) => body.territories.includes(t));
    }
    if (!("currency" in row) && !("territories" in row)) {
      return jsonError(400, "VALIDATION_ERROR", "Nichts zu speichern");
    }

    const { data, error } = await ctx.db
      .from("finance_settings")
      .upsert(row, { onConflict: "workspace_id" })
      .select("currency, territories")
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

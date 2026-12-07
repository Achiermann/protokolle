import { NextResponse } from "next/server";
import { bookingContext, jsonError } from "@/lib/bookingApi";
import { CURRENCIES, toAmount } from "@/lib/financeApi";

const unlinked = (query) =>
  query.is("booking_project_id", null).is("timeline_project_id", null);

// PATCH /api/finance/projects/:id — { name?, opening_balance?, currency? }
export async function PATCH(request, { params }) {
  try {
    const { id } = await params;
    const ctx = await bookingContext();
    if (ctx.error) return ctx.error;
    const body = await request.json();
    const updates = {};

    if ("name" in body) {
      const name = typeof body.name === "string" ? body.name.trim() : "";
      if (!name) {
        return jsonError(400, "VALIDATION_ERROR", "Name darf nicht leer sein");
      }
      updates.name = name;
    }
    if ("opening_balance" in body) {
      const value =
        body.opening_balance == null ? 0 : toAmount(body.opening_balance);
      if (value === null) {
        return jsonError(400, "VALIDATION_ERROR", "Ungültiger Anfangsbestand");
      }
      updates.opening_balance = value;
    }
    // Display currency only; amounts stay in CHF (migration 0056).
    if ("currency" in body) {
      if (!CURRENCIES.includes(body.currency)) {
        return jsonError(400, "VALIDATION_ERROR", "Ungültige Währung");
      }
      updates.currency = body.currency;
    }
    if (Object.keys(updates).length === 0) {
      return jsonError(400, "VALIDATION_ERROR", "Nichts zu speichern");
    }

    let query = ctx.db
      .from("finance_projects")
      .update(updates)
      .eq("id", id)
      .eq("workspace_id", ctx.workspaceId);
    // A linked project takes its name from Booking / Timeline.
    if (updates.name) query = unlinked(query);
    const { data, error } = await query.select("*").maybeSingle();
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

// DELETE /api/finance/projects/:id — the project and all its Buchungen.
// Only Finanzen-only projects; linked ones go with their Booking / Timeline
// project.
export async function DELETE(request, { params }) {
  try {
    const { id } = await params;
    const ctx = await bookingContext();
    if (ctx.error) return ctx.error;
    const { data, error } = await unlinked(
      ctx.db
        .from("finance_projects")
        .delete()
        .eq("id", id)
        .eq("workspace_id", ctx.workspaceId),
    ).select("id");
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

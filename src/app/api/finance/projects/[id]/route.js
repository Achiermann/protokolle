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
// DELETE /api/finance/projects/:id — the ledger project with all its
// Buchungen (FK cascade). A project linked to Booking or the Timeline goes
// there too (with its shows, …): one project, deleted everywhere. The ledger
// project goes first, so the source's ledger_drop_empty trigger has nothing
// left to keep.
export async function DELETE(request, { params }) {
  try {
    const { id } = await params;
    const ctx = await bookingContext();
    if (ctx.error) return ctx.error;
    const { data, error } = await ctx.db
      .from("finance_projects")
      .delete()
      .eq("id", id)
      .eq("workspace_id", ctx.workspaceId)
      .select("id, booking_project_id, timeline_project_id");
    if (error) throw error;
    if (!data?.length) return jsonError(403, "FORBIDDEN", "Keine Berechtigung");
    const { booking_project_id, timeline_project_id } = data[0];
    if (booking_project_id) {
      const { error: sourceError } = await ctx.db
        .from("booking_projects")
        .delete()
        .eq("id", booking_project_id)
        .eq("workspace_id", ctx.workspaceId);
      if (sourceError) throw sourceError;
    }
    if (timeline_project_id) {
      const { error: sourceError } = await ctx.db
        .from("projects")
        .delete()
        .eq("id", timeline_project_id)
        .eq("workspace_id", ctx.workspaceId);
      if (sourceError) throw sourceError;
    }
    return new NextResponse(null, { status: 204 });
  } catch (error) {
    return jsonError(
      500,
      "DELETE_ERROR",
      error.message || "Löschen fehlgeschlagen",
    );
  }
}

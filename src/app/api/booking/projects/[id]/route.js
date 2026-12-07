import { NextResponse } from "next/server";
import { bookingContext, isIsoDate, jsonError } from "@/lib/bookingApi";

const COUNTRY_CODE = /^[A-Z]{2}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// PATCH /api/booking/projects/:id — { name?, territories?, selected_venues?,
// start_date?, end_date?, exclude_from_ledger? }
// (admins only, via RLS). territories: country codes (CH, DE, …), stored
// sorted and unique. selected_venues: venue ids for Booking › Auswahl.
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

    if ("territories" in body) {
      const list = body.territories;
      if (
        !Array.isArray(list) ||
        !list.every((c) => typeof c === "string" && COUNTRY_CODE.test(c))
      ) {
        return jsonError(400, "VALIDATION_ERROR", "Ungültiges Territorium");
      }
      updates.territories = [...new Set(list)].sort();
    }

    if ("selected_venues" in body) {
      const list = body.selected_venues;
      if (
        !Array.isArray(list) ||
        !list.every((id) => typeof id === "string" && UUID.test(id))
      ) {
        return jsonError(400, "VALIDATION_ERROR", "Ungültige Auswahl");
      }
      updates.selected_venues = [...new Set(list)];
    }

    // Zeitraum: either date may be cleared (null); the DB keeps end >= start.
    for (const key of ["start_date", "end_date"]) {
      if (!(key in body)) continue;
      const value = body[key];
      if (value !== null && !isIsoDate(value)) {
        return jsonError(400, "VALIDATION_ERROR", "Ungültiges Datum");
      }
      updates[key] = value;
    }

    // "Nicht in Buchhaltung" (Finanzen › Projektbuchhaltung).
    if ("exclude_from_ledger" in body) {
      if (typeof body.exclude_from_ledger !== "boolean") {
        return jsonError(400, "VALIDATION_ERROR", "Ungültiger Wert");
      }
      updates.exclude_from_ledger = body.exclude_from_ledger;
    }

    if (Object.keys(updates).length === 0) {
      return jsonError(400, "VALIDATION_ERROR", "Nichts zu speichern");
    }

    const { data, error } = await ctx.db
      .from("booking_projects")
      .update(updates)
      .eq("id", id)
      .eq("workspace_id", ctx.workspaceId)
      .select("*")
      .maybeSingle();

    if (error) throw error;
    if (!data) {
      return jsonError(403, "FORBIDDEN", "Keine Berechtigung");
    }
    return NextResponse.json({ item: data });
  } catch (error) {
    return jsonError(
      500,
      "UPDATE_ERROR",
      error.message || "Speichern fehlgeschlagen",
    );
  }
}

// DELETE /api/booking/projects/:id (admins only, via RLS). Its shows, venue
// selection, mails and member access go with it (FK cascade). Its ledger
// project goes too when it has no Buchungen; otherwise it stays in Finanzen
// as a project of its own (trigger ledger_drop_empty, migration 0053).
export async function DELETE(request, { params }) {
  try {
    const { id } = await params;
    const ctx = await bookingContext();
    if (ctx.error) return ctx.error;
    const { data, error } = await ctx.db
      .from("booking_projects")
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

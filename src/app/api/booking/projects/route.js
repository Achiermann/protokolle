import { NextResponse } from "next/server";
import { bookingContext, isIsoDate, jsonError } from "@/lib/bookingApi";

const KINDS = ["tour", "tour_ausland", "konzertphase", "show", "other"];

// POST /api/booking/projects — { name, kind?, start_date?, end_date?,
// exclude_from_ledger? }
// (admins only, via RLS). kind defaults to "tour". The timeline creates
// Tour/Konzertphase/Show projects here, with their period.
export async function POST(request) {
  try {
    const ctx = await bookingContext();
    if (ctx.error) return ctx.error;
    const body = await request.json();
    const name = typeof body.name === "string" ? body.name.trim() : "";
    const kind = KINDS.includes(body.kind) ? body.kind : "tour";
    const start_date = body.start_date ?? null;
    const end_date = body.end_date ?? null;
    // "Nicht in Buchhaltung": keeps it out of Finanzen › Projektbuchhaltung.
    const exclude_from_ledger = body.exclude_from_ledger === true;

    if (!name) {
      return jsonError(400, "VALIDATION_ERROR", "Name fehlt");
    }
    if (
      (start_date !== null && !isIsoDate(start_date)) ||
      (end_date !== null && !isIsoDate(end_date)) ||
      (start_date && end_date && end_date < start_date)
    ) {
      return jsonError(400, "VALIDATION_ERROR", "Ungültiger Zeitraum");
    }

    const { data, error } = await ctx.db
      .from("booking_projects")
      .insert([
        {
          workspace_id: ctx.workspaceId,
          name,
          kind,
          start_date,
          end_date,
          exclude_from_ledger,
        },
      ])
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

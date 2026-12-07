import { NextResponse } from "next/server";
import { bookingContext, isIsoDate, jsonError } from "@/lib/bookingApi";
import { PROJECT_KINDS } from "@/lib/projectKinds";

// POST /api/finance/projects/:id/kind — { kind, start_date?, end_date? }
// Projekteinstellungen › Art. The project moves to where its Art lives
// (Booking or Timeline) with its Buchungen kept; see migration 0059
// (ledger_set_project_kind, which also checks admin rights). start_date /
// end_date only count for a Finanzen-only project, which has no Zeitraum of
// its own yet.
export async function POST(request, { params }) {
  try {
    const { id } = await params;
    const ctx = await bookingContext();
    if (ctx.error) return ctx.error;
    const body = await request.json();

    if (!PROJECT_KINDS.some((k) => k.value === body.kind)) {
      return jsonError(400, "VALIDATION_ERROR", "Unbekannte Art");
    }
    const start = body.start_date || null;
    const end = body.end_date || null;
    if ((start && !isIsoDate(start)) || (end && !isIsoDate(end))) {
      return jsonError(400, "VALIDATION_ERROR", "Ungültiger Zeitraum");
    }

    const { error } = await ctx.db.rpc("ledger_set_project_kind", {
      p_project: id,
      p_kind: body.kind,
      p_start: start,
      p_end: end,
    });
    // The function's own messages (Keine Berechtigung, Zeitraum fehlt, hat
    // Shows …) are meant for the user.
    if (error) return jsonError(400, "KIND_ERROR", error.message);
    return new NextResponse(null, { status: 204 });
  } catch (error) {
    return jsonError(
      500,
      "UPDATE_ERROR",
      error.message || "Art konnte nicht geändert werden",
    );
  }
}

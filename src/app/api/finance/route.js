import { NextResponse } from "next/server";
import { bookingContext, jsonError } from "@/lib/bookingApi";

// GET /api/finance — Finanzen › Projektbuchhaltung of the active workspace:
// every bookkeeping project and all their Buchungen in one round trip.
export async function GET() {
  try {
    const ctx = await bookingContext();
    if (ctx.error) return ctx.error;

    const [projects, entries] = await Promise.all([
      ctx.db
        .from("finance_projects")
        .select("*")
        .eq("workspace_id", ctx.workspaceId)
        .order("created_at", { ascending: true }),
      ctx.db
        .from("finance_entries")
        .select("*")
        .eq("workspace_id", ctx.workspaceId)
        .order("entry_date", { ascending: true })
        .order("created_at", { ascending: true }),
    ]);
    if (projects.error) throw projects.error;
    if (entries.error) throw entries.error;

    return NextResponse.json({
      projects: projects.data,
      entries: entries.data,
    });
  } catch (error) {
    return jsonError(
      500,
      "FETCH_ERROR",
      error.message || "Buchhaltung konnte nicht geladen werden",
    );
  }
}

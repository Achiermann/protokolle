import { NextResponse } from "next/server";
import { bookingContext, jsonError } from "@/lib/bookingApi";

// GET /api/finance — Finanzen › Projektbuchhaltung of the active workspace:
// every bookkeeping project and all their Buchungen in one round trip.
// Projects whose Booking / Timeline source is marked "Nicht in Buchhaltung"
// are hidden (migration 0053), and so are their Buchungen.
export async function GET() {
  try {
    const ctx = await bookingContext();
    if (ctx.error) return ctx.error;

    const [projects, entries, settings] = await Promise.all([
      ctx.db
        .from("finance_projects")
        .select("*")
        .eq("workspace_id", ctx.workspaceId)
        .eq("hidden", false)
        .order("created_at", { ascending: true }),
      ctx.db
        .from("finance_entries")
        .select("*")
        .eq("workspace_id", ctx.workspaceId)
        .order("entry_date", { ascending: true })
        .order("created_at", { ascending: true }),
      // Übersicht's currency (migration 0058; no row = CHF) and the
      // Territorien Schweiz (0060; empty = all cantons).
      ctx.db
        .from("finance_settings")
        .select("currency, territories")
        .eq("workspace_id", ctx.workspaceId)
        .maybeSingle(),
    ]);
    if (projects.error) throw projects.error;
    if (entries.error) throw entries.error;
    if (settings.error) throw settings.error;

    const visible = new Set(projects.data.map((p) => p.id));
    return NextResponse.json({
      projects: projects.data,
      entries: entries.data.filter((e) => visible.has(e.project_id)),
      currency: settings.data?.currency || "CHF",
      territories: settings.data?.territories || [],
    });
  } catch (error) {
    return jsonError(
      500,
      "FETCH_ERROR",
      error.message || "Buchhaltung konnte nicht geladen werden",
    );
  }
}

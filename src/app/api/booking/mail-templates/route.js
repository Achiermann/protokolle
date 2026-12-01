import { NextResponse } from "next/server";
import { bookingContext, jsonError } from "@/lib/bookingApi";
import { sanitizeMailHtml } from "@/lib/mailout";

// Booking › Mailout: Mail-Vorlagen of the workspace (admins only, via RLS).

// GET /api/booking/mail-templates
export async function GET() {
  try {
    const ctx = await bookingContext();
    if (ctx.error) return ctx.error;
    const { data, error } = await ctx.db
      .from("booking_mail_templates")
      .select("*")
      .eq("workspace_id", ctx.workspaceId)
      .order("name", { ascending: true });
    if (error) throw error;
    return NextResponse.json({ items: data });
  } catch (error) {
    return jsonError(
      500,
      "FETCH_ERROR",
      error.message || "Vorlagen konnten nicht geladen werden",
    );
  }
}

// POST /api/booking/mail-templates — { name, subject?, body_html? }
export async function POST(request) {
  try {
    const ctx = await bookingContext();
    if (ctx.error) return ctx.error;
    const body = await request.json();
    const name = typeof body.name === "string" ? body.name.trim() : "";
    if (!name) return jsonError(400, "VALIDATION_ERROR", "Name fehlt");

    const { data, error } = await ctx.db
      .from("booking_mail_templates")
      .insert({
        workspace_id: ctx.workspaceId,
        name,
        subject: typeof body.subject === "string" ? body.subject : null,
        body_html: sanitizeMailHtml(body.body_html),
      })
      .select("*")
      .single();
    if (error) throw error;
    return NextResponse.json({ item: data }, { status: 201 });
  } catch (error) {
    return jsonError(
      500,
      "CREATE_ERROR",
      error.message || "Vorlage konnte nicht erstellt werden",
    );
  }
}

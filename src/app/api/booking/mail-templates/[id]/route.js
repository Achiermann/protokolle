import { NextResponse } from "next/server";
import { bookingContext, jsonError } from "@/lib/bookingApi";
import { sanitizeMailHtml } from "@/lib/mailout";

// PATCH /api/booking/mail-templates/:id — { name?, subject?, body_html? }
export async function PATCH(request, { params }) {
  try {
    const { id } = await params;
    const ctx = await bookingContext();
    if (ctx.error) return ctx.error;
    const body = await request.json();

    const updates = {};
    if ("name" in body) {
      const name = typeof body.name === "string" ? body.name.trim() : "";
      if (!name) return jsonError(400, "VALIDATION_ERROR", "Name fehlt");
      updates.name = name;
    }
    if ("subject" in body) {
      updates.subject = typeof body.subject === "string" ? body.subject : null;
    }
    if ("body_html" in body) {
      updates.body_html = sanitizeMailHtml(body.body_html);
    }
    if (Object.keys(updates).length === 0) {
      return jsonError(400, "VALIDATION_ERROR", "Nichts zu speichern");
    }

    const { data, error } = await ctx.db
      .from("booking_mail_templates")
      .update(updates)
      .eq("id", id)
      .eq("workspace_id", ctx.workspaceId)
      .select("*")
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

// DELETE /api/booking/mail-templates/:id
export async function DELETE(request, { params }) {
  try {
    const { id } = await params;
    const ctx = await bookingContext();
    if (ctx.error) return ctx.error;
    const { data, error } = await ctx.db
      .from("booking_mail_templates")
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

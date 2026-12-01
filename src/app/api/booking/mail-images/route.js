import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { bookingContext, jsonError } from "@/lib/bookingApi";
import { createSupabaseAdminClient } from "@/db/supabase-admin";

// POST /api/booking/mail-images — multipart "file": an image for a
// Mail-Vorlage. Admins only; stored in the public booking-mail-images bucket
// (service role, after the admin check) and returned as { url }.

const BUCKET = "booking-mail-images";
const MAX_BYTES = 5 * 1024 * 1024;
const TYPES = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/gif": "gif",
  "image/webp": "webp",
};

export async function POST(request) {
  try {
    const ctx = await bookingContext();
    if (ctx.error) return ctx.error;

    const { data: isAdmin, error: adminError } = await ctx.db.rpc(
      "is_workspace_admin",
      { ws_id: ctx.workspaceId },
    );
    if (adminError) throw adminError;
    if (!isAdmin) return jsonError(403, "FORBIDDEN", "Keine Berechtigung");

    const form = await request.formData();
    const file = form.get("file");
    if (!file || typeof file === "string") {
      return jsonError(400, "VALIDATION_ERROR", "Keine Datei");
    }
    const ext = TYPES[file.type];
    if (!ext) {
      return jsonError(400, "VALIDATION_ERROR", "Nur PNG, JPG, GIF oder WebP");
    }
    if (file.size > MAX_BYTES) {
      return jsonError(400, "VALIDATION_ERROR", "Bild ist grösser als 5 MB");
    }

    const path = `${ctx.workspaceId}/${crypto.randomUUID()}.${ext}`;
    const storage = createSupabaseAdminClient().storage.from(BUCKET);
    const { error } = await storage.upload(
      path,
      Buffer.from(await file.arrayBuffer()),
      { contentType: file.type, upsert: false },
    );
    if (error) throw error;
    const { data } = storage.getPublicUrl(path);
    return NextResponse.json({ url: data.publicUrl }, { status: 201 });
  } catch (error) {
    return jsonError(
      500,
      "UPLOAD_ERROR",
      error.message || "Bild konnte nicht hochgeladen werden",
    );
  }
}

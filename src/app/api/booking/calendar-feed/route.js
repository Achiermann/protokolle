import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { getAuthUser } from "@/db/supabase-server";
import { bookingContext, jsonError } from "@/lib/bookingApi";

// The caller's calendar subscription link for the current workspace
// (Einstellungen › Kalender-Abo). RLS: everyone manages only their own row.

const newToken = () => randomBytes(24).toString("hex");

// Always the live domain, also when the link is fetched on localhost: a
// calendar app can't reach localhost, and dev and prod share one database,
// so the token works there. CALENDAR_BASE_URL overrides it (e.g. a preview).
const BASE_URL = (
  process.env.CALENDAR_BASE_URL || "https://protokolle.studio-sidefin.ch"
).replace(/\/+$/, "");

// `request` stays in the signature for the callers; the host comes from
// BASE_URL, not from the request.
const feedUrl = (_request, token) => `${BASE_URL}/api/calendar/${token}.ics`;

async function context() {
  const ctx = await bookingContext();
  if (ctx.error) return ctx;
  const {
    data: { user },
  } = await getAuthUser(ctx.supabase);
  if (!user)
    return { error: jsonError(401, "UNAUTHORIZED", "Nicht angemeldet") };
  return { ...ctx, userId: user.id };
}

async function insertFeed(ctx) {
  const { data, error } = await ctx.db
    .from("calendar_feeds")
    .insert([
      { token: newToken(), user_id: ctx.userId, workspace_id: ctx.workspaceId },
    ])
    .select("token")
    .single();
  if (error) throw error;
  return data.token;
}

// GET — the existing link, created on first use.
export async function GET(request) {
  try {
    const ctx = await context();
    if (ctx.error) return ctx.error;
    const { data, error } = await ctx.db
      .from("calendar_feeds")
      .select("token")
      .eq("user_id", ctx.userId)
      .eq("workspace_id", ctx.workspaceId)
      .maybeSingle();
    if (error) throw error;
    const token = data?.token || (await insertFeed(ctx));
    return NextResponse.json({ url: feedUrl(request, token) });
  } catch (error) {
    return jsonError(500, "FEED_ERROR", error.message || "Fehlgeschlagen");
  }
}

// POST — replace the link; the old one stops working at once.
export async function POST(request) {
  try {
    const ctx = await context();
    if (ctx.error) return ctx.error;
    const { error } = await ctx.db
      .from("calendar_feeds")
      .delete()
      .eq("user_id", ctx.userId)
      .eq("workspace_id", ctx.workspaceId);
    if (error) throw error;
    const token = await insertFeed(ctx);
    return NextResponse.json({ url: feedUrl(request, token) });
  } catch (error) {
    return jsonError(500, "FEED_ERROR", error.message || "Fehlgeschlagen");
  }
}

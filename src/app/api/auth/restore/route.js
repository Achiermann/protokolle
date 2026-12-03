import { NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";

// Same pattern as in lib/sessionBackup.js (client module, not imported here).
const AUTH_COOKIE_RE = /^sb-[a-z0-9]+-auth-token(\.\d+)?$/;

// POST /api/auth/restore — sets the session cookies again from the
// localStorage backup (see lib/sessionBackup.js) after the PWA lost them.
// The cookies are only accepted if Supabase confirms the session: an
// expired access token is refreshed with the backed-up refresh token, and
// the response carries the resulting (possibly rotated) cookies.
const MAX_COOKIES = 10;
const MAX_VALUE_LENGTH = 4096;

export async function POST(request) {
  let body;
  try {
    body = await request.json();
  } catch {
    body = null;
  }

  const provided = Object.entries(body?.cookies || {})
    .filter(
      ([name, value]) =>
        AUTH_COOKIE_RE.test(name) &&
        typeof value === "string" &&
        value.length <= MAX_VALUE_LENGTH,
    )
    .slice(0, MAX_COOKIES)
    .map(([name, value]) => ({ name, value }));

  if (provided.length === 0) {
    return NextResponse.json(
      {
        error: { code: "VALIDATION_ERROR", message: "Keine Sitzung vorhanden" },
      },
      { status: 400 },
    );
  }

  // Cookie writes from the Supabase client (refresh) in call order; applied
  // after the provided cookies so a rotated token wins.
  const updates = [];
  const supabase = createServerClient(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_ANON_KEY,
    {
      cookies: {
        getAll: () => provided,
        setAll: (cookiesToSet) => updates.push(...cookiesToSet),
      },
    },
  );

  const { data, error } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  if (error || !userId) {
    return NextResponse.json(
      { error: { code: "UNAUTHORIZED", message: "Sitzung abgelaufen" } },
      { status: 401 },
    );
  }

  const response = NextResponse.json({ success: true });
  // Same lifetime as supabase-ssr gives its own cookies.
  const cookieOptions = {
    path: "/",
    sameSite: "lax",
    maxAge: 400 * 24 * 60 * 60,
  };
  for (const { name, value } of provided) {
    response.cookies.set(name, value, cookieOptions);
  }
  for (const { name, value, options } of updates) {
    response.cookies.set(name, value, options);
  }

  // The workspace cookie is httpOnly, so it can't be backed up as is; the
  // backup carries the id and it is set again if the user is still a member.
  const workspaceId =
    typeof body.workspaceId === "string" ? body.workspaceId : null;
  if (workspaceId && !request.cookies.get("workspace_id")?.value) {
    const { data: membership } = await supabase
      .schema("protokoll_app")
      .from("workspace_members")
      .select("id")
      .eq("workspace_id", workspaceId)
      .eq("user_id", userId)
      .maybeSingle();
    if (membership) {
      response.cookies.set("workspace_id", workspaceId, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        path: "/",
        maxAge: 60 * 60 * 24 * 365,
      });
    }
  }

  return response;
}

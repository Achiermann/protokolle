import { cookies } from "next/headers";
import { createSupabaseServerClient, getAuthUser } from "@/db/supabase-server";
import { claimInvitations } from "@/lib/claimInvitations";

// Server-only: the signed-in user, the selected workspace and their role in
// it — what the client keeps in useAuthStore. Used by /api/auth/session and
// by the pages, which render it straight into the HTML so the app needs no
// extra round trip before it can show anything.
//
// One auth check (local JWT verification, see getAuthUser), then everything
// else in parallel: membership + workspace in one joined query, the profile
// name, and the best-effort invitation claim.
export async function loadSession() {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await getAuthUser(supabase);
  if (!user) return { user: null, workspace: null, role: null };

  const cookieStore = await cookies();
  const workspaceId = cookieStore.get("workspace_id")?.value || null;
  const db = supabase.schema("protokoll_app");

  const [membershipResult, profileResult] = await Promise.all([
    workspaceId
      ? db
          .from("workspace_members")
          .select("role, workspaces(id, name, booking_personas)")
          .eq("workspace_id", workspaceId)
          .eq("user_id", user.id)
          .maybeSingle()
      : Promise.resolve({ data: null }),
    db.from("profiles").select("name").eq("id", user.id).maybeSingle(),
    claimInvitations(user),
  ]);

  const membership = membershipResult.data;
  return {
    user: {
      id: user.id,
      email: user.email,
      name: profileResult.data?.name || null,
    },
    workspace: membership?.workspaces || null,
    role: membership?.role || null,
  };
}

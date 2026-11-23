import { createSupabaseAdminClient } from "@/db/supabase-admin";

// Turns pending workspace invitations for the signed-in user's email into
// memberships, then deletes them. Only for confirmed emails, so nobody can
// claim an invite by registering someone else's address. Idempotent and best
// effort: a failure is logged and never blocks the caller.
//
// `user` only needs { id, email } (e.g. from the session JWT). The common case
// — no pending invitation — costs a single query; the confirmation check (an
// Auth admin lookup) only runs when there is something to claim.
export async function claimInvitations(user) {
  if (!user?.id || !user?.email) return;

  try {
    const admin = createSupabaseAdminClient();
    const db = admin.schema("protokoll_app");
    const email = user.email.toLowerCase();

    const { data: invites, error } = await db
      .from("workspace_invitations")
      .select("id, workspace_id, role")
      .eq("email", email);
    if (error) throw error;
    if (!invites?.length) return;

    const { data: authData, error: authError } =
      await admin.auth.admin.getUserById(user.id);
    if (authError) throw authError;
    const authUser = authData?.user;
    if (
      !authUser?.email_confirmed_at ||
      authUser.email?.toLowerCase() !== email
    )
      return;

    // Accounts created by another app on the shared auth have no profile yet.
    const { error: profileError } = await db
      .from("profiles")
      .upsert([{ id: user.id, email }], {
        onConflict: "id",
        ignoreDuplicates: true,
      });
    if (profileError) throw profileError;

    const { error: memberError } = await db.from("workspace_members").upsert(
      invites.map((i) => ({
        workspace_id: i.workspace_id,
        user_id: user.id,
        role: i.role,
      })),
      { onConflict: "workspace_id,user_id", ignoreDuplicates: true },
    );
    if (memberError) throw memberError;

    const { error: deleteError } = await db
      .from("workspace_invitations")
      .delete()
      .in(
        "id",
        invites.map((i) => i.id),
      );
    if (deleteError) throw deleteError;
  } catch (error) {
    console.error("[claimInvitations]", error);
  }
}

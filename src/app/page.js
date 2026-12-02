import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/db/supabase-server";
import { loadSession } from "@/lib/session";
import { loadEntries } from "@/lib/initialData";
import { BOOKING_PATH } from "@/lib/returnTo";
import { isAdminRole } from "./stores/useAuthStore";
import ClientWrapper from "./components/ClientWrapper";

// `/` is Protokolle; `/?app=f` opens Finanzen, `/?app=d` the Dashboard. Booking lives at /booking.
// The session — and for Protokolle the entries — are loaded here, in parallel,
// and rendered into the HTML: the app shows content with the first response
// instead of waiting for (possibly cold) API functions afterwards.
export default async function Home({ searchParams }) {
  const { app } = await searchParams;
  const initialApp = app === "f" || app === "d" ? app : "p";
  const workspaceId = (await cookies()).get("workspace_id")?.value;

  const [session, initialEntries] = await Promise.all([
    loadSession(),
    // RLS returns nothing to a non-member, so starting before the session
    // check is safe; a failure just leaves the loading to the client.
    initialApp === "p" && workspaceId
      ? createSupabaseServerClient()
          .then((supabase) => loadEntries(supabase, workspaceId))
          .then((data) => data.items)
          .catch(() => null)
      : null,
  ]);

  if (!session.user) redirect("/login");
  // The workspace cookie points at a workspace the user is no longer in.
  if (!session.workspace) redirect("/workspace");
  // Members only have Booking; send them there before anything renders.
  if (!isAdminRole(session.role)) redirect(BOOKING_PATH);

  return (
    <ClientWrapper
      initialApp={initialApp}
      initialSession={session}
      initialEntries={initialEntries}
    />
  );
}

import { useEffect } from "react";
import { useAuthStore } from "../stores/useAuthStore";
import { useEntriesStore } from "../stores/useEntriesStore";
import { useTodosStore } from "../stores/useTodosStore";
import { useEventsStore } from "../stores/useEventsStore";
import { useProjectsStore } from "../stores/useProjectsStore";
import { useChangelogStore } from "../stores/useChangelogStore";
import { useBookingStore } from "../stores/useBookingStore";
import { useFinanceStore } from "../stores/useFinanceStore";
import { useDashboardStore } from "../stores/useDashboardStore";
import {
  getSupabaseBrowserClient,
  isRealtimeConfigured,
  setWorkspaceChannel,
} from "@/db/supabase-browser";

// Realtime "doorbell": every client in a workspace joins the same broadcast
// channel. After a successful mutation the stores send a tiny ping (see
// pingWorkspaceChange in supabase-browser.js); everyone else reacts by
// silently refetching entries and todos through the normal API routes. No app
// data travels over the channel, and our own pings are not echoed back
// (broadcast.self = false) — the local store is already up to date after a
// mutation. If the websocket is unavailable, the app degrades to the slow
// fallback poll and on-focus refetch in useEntriesSync.
export function useRealtimeSync(enabled = true) {
  const workspaceId = useAuthStore((state) => state.workspace?.id);

  useEffect(() => {
    if (!enabled || !workspaceId) return undefined;
    if (!isRealtimeConfigured()) {
      console.warn(
        "Realtime sync disabled: NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_ANON_KEY are not set.",
      );
      return undefined;
    }

    // `withEntries: false` on tab focus: useEntriesSync refetches entries
    // on focus already.
    const refetchAll = ({ withEntries = true } = {}) => {
      // Entry edits can also create or change todos via the server-side /todo
      // marker sync, and events and projects feed the timeline; the changelog
      // feeds its sidebar badge. Only stores some view has actually loaded
      // are refetched — the others load fresh when their view opens.
      const refetch = (store, fetchName) => {
        const state = store.getState();
        if (state.loaded) state[fetchName]({ silent: true });
      };
      if (withEntries) refetch(useEntriesStore, "fetchEntries");
      refetch(useTodosStore, "fetchTodos");
      refetch(useEventsStore, "fetchEvents");
      refetch(useProjectsStore, "fetchProjects");
      refetch(useChangelogStore, "fetchChangelog");
      refetch(useBookingStore, "fetchBooking");
      refetch(useFinanceStore, "fetchFinance");
      // The Dashboard spans all workspaces; pings come from this one only,
      // the focus refetch below covers the rest.
      const dashboard = useDashboardStore.getState();
      if (dashboard.data) dashboard.fetchDashboard().catch(() => {});
    };

    // Back in the tab: whatever changed meanwhile (pings missed while the
    // tab slept, other workspaces for the Dashboard) comes in.
    const onVisibilityChange = () => {
      if (document.visibilityState === "visible")
        refetchAll({ withEntries: false });
    };
    document.addEventListener("visibilitychange", onVisibilityChange);

    // Refetch on every (re)subscribe except the very first, which coincides
    // with the mount fetches from useEntriesSync / ensureTodos. A resubscribe
    // means the websocket was down and pings may have been missed meanwhile.
    let hasSubscribedOnce = false;
    let cancelled = false;
    let supabase = null;
    let channel = null;

    // The client library is loaded on demand (see getSupabaseBrowserClient),
    // so the subscription starts once it has arrived — unless the effect was
    // cleaned up meanwhile.
    getSupabaseBrowserClient().then((client) => {
      if (cancelled) return;
      supabase = client;
      channel = supabase.channel(`workspace:${workspaceId}`, {
        config: { broadcast: { self: false } },
      });

      channel
        .on("broadcast", { event: "change" }, () => refetchAll())
        .subscribe((status) => {
          if (status !== "SUBSCRIBED") return;
          if (hasSubscribedOnce) refetchAll();
          hasSubscribedOnce = true;
        });

      setWorkspaceChannel(channel);
    });

    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", onVisibilityChange);
      if (!channel) return;
      setWorkspaceChannel(null);
      supabase.removeChannel(channel);
    };
  }, [enabled, workspaceId]);
}

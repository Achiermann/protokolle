import { create } from "zustand";

// Client cache for the Dashboard (/api/dashboard). Opening the Dashboard
// shows the last data at once and refreshes it in the background — no empty
// "Wird geladen..." on every visit. The cache is also kept in sessionStorage,
// so it survives the full page loads of a workspace switch or a hop to
// Booking and back (same tab only; tagged with the user it belongs to).

const STORAGE_KEY = "dashboard-cache";
// Dashboard › Timeline (/api/dashboard/timeline), cached the same way.
const TIMELINE_KEY = "dashboard-timeline-cache";

const readCache = (userId, key = STORAGE_KEY) => {
  try {
    const cached = JSON.parse(sessionStorage.getItem(key));
    return cached?.userId === userId ? cached.data : null;
  } catch {
    return null;
  }
};

const writeCache = (userId, data, key = STORAGE_KEY) => {
  try {
    sessionStorage.setItem(key, JSON.stringify({ userId, data }));
  } catch {
    // storage blocked or full: the in-memory cache still works
  }
};

export const useDashboardStore = create((set, get) => ({
  // *** VARIABLES ***
  // { todos, changelog, replies, upcoming, today, until } or null.
  data: null,
  // { workspaces, todos, events, entries, projects, bookingProjects } or null.
  timeline: null,
  timelineUserId: null,
  userId: null,
  // A fetch is under way (only shown while there is no data yet).
  loading: false,

  // *** FUNCTIONS/HANDLERS ***
  // Show what we have (memory, else this tab's sessionStorage), then
  // revalidate. Concurrent calls share one request.
  ensureDashboard: async (userId) => {
    if (!userId) return;
    if (get().userId !== userId) {
      set({ userId, data: readCache(userId) });
    }
    return get().fetchDashboard();
  },

  fetchDashboard: async () => {
    if (inflight) return inflight;
    set({ loading: true });
    inflight = (async () => {
      try {
        const response = await fetch("/api/dashboard");
        if (!response.ok) throw new Error("Dashboard fetch failed");
        const data = await response.json();
        set({ data });
        writeCache(get().userId, data);
      } finally {
        set({ loading: false });
        inflight = null;
      }
    })();
    return inflight;
  },

  // Timeline across all workspaces: cached first, then revalidated.
  ensureTimeline: async (userId) => {
    if (!userId) return;
    if (get().timelineUserId !== userId) {
      set({
        timelineUserId: userId,
        timeline: readCache(userId, TIMELINE_KEY),
      });
    }
    if (timelineInflight) return timelineInflight;
    timelineInflight = (async () => {
      try {
        const response = await fetch("/api/dashboard/timeline");
        if (!response.ok) throw new Error("Dashboard timeline fetch failed");
        const timeline = await response.json();
        set({ timeline });
        writeCache(userId, timeline, TIMELINE_KEY);
      } finally {
        timelineInflight = null;
      }
    })();
    return timelineInflight;
  },

  // Local edits (tick off, rename, mark read): `updater(data) → data`.
  setData: (updater) => {
    const data = updater(get().data);
    set({ data });
    writeCache(get().userId, data);
  },
}));

let inflight = null;
let timelineInflight = null;

import { create } from "zustand";
import { isFresh, shareInflight } from "@/lib/shareInflight";
import { pingWorkspaceChange } from "@/db/supabase-browser";
import { cacheScope, readStoreCache, writeStoreCache } from "@/lib/storeCache";
import { useAuthStore } from "./useAuthStore";

// Cache scope: the signed-in user × active workspace (see lib/storeCache).
const scope = () => cacheScope(useAuthStore.getState());

// Store state from a /api/booking response (fetched, cached or seeded).
const fromResponse = (data) => ({
  venues: data.venues || [],
  projects: data.projects || [],
  shows: data.shows || [],
  projectMembers: data.projectMembers || [],
  projectVenues: data.projectVenues || [],
  venueTags: data.venueTags || [],
});

// Client source of truth for the booking app (b): venues, booking projects
// and shows of the active workspace, fetched together from /api/booking.
export const useBookingStore = create((set, get) => ({
  // *** VARIABLES ***
  venues: [],
  projects: [],
  shows: [],
  // { project_id, user_id } — non-admins who may see a project.
  projectMembers: [],
  // { project_id, venue_id, status, contacted_on, feedback, comment } —
  // Booking › Auswahl state; a missing row = "nicht angeschrieben", empty.
  projectVenues: [],
  // Venues / Festivals › Tags: { id, name, color, position }.
  venueTags: [],
  loaded: false,
  loadedAt: 0, // when the data last arrived (fetch or seed)
  loading: false,
  error: null,

  // *** FUNCTIONS/HANDLERS ***
  fetchBooking: async ({ silent = false } = {}) => {
    if (!silent) set({ loading: true, error: null });
    try {
      const response = await fetch("/api/booking");
      if (!response.ok) {
        throw new Error("Failed to fetch booking data");
      }
      const data = await response.json();
      set({
        ...fromResponse(data),
        loaded: true,
        loadedAt: Date.now(),
        loading: false,
      });
      writeStoreCache("booking", scope(), data);
    } catch (error) {
      if (silent) return;
      set({ error: error.message, loading: false });
    }
  },

  // Spinner only on the first ever load; afterwards revalidate silently.
  // The last known data (this or an earlier page load) shows at once.
  ensureBooking: shareInflight(() => {
    if (isFresh(get().loadedAt)) return undefined;
    if (!get().loaded) {
      const cached = readStoreCache("booking", scope());
      if (cached) set({ ...fromResponse(cached), loaded: true });
    }
    if (get().loaded) {
      return get().fetchBooking({ silent: true });
    }
    return get().fetchBooking();
  }),

  // Data rendered into the page by the server (see app/booking/page.js).
  seedBooking: (data) => {
    set({
      ...fromResponse(data),
      loaded: true,
      loadedAt: Date.now(),
      loading: false,
    });
    writeStoreCache("booking", scope(), data);
  },

  resetBooking: () =>
    set({
      venues: [],
      projects: [],
      shows: [],
      projectMembers: [],
      projectVenues: [],
      venueTags: [],
      loaded: false,
      loadedAt: 0,
      loading: false,
      error: null,
    }),

  // Inline edits from the Intern sheet: applied locally at once, replaced by
  // the server's row on success, rolled back on failure.
  updateShow: (id, updates) =>
    patchRow(set, get, "shows", "shows", id, updates),
  updateVenue: (id, updates) =>
    patchRow(set, get, "venues", "venues", id, updates),

  // extra: { kind, start_date, end_date } — the timeline creates Tour /
  // Konzertphase / Show projects with their period.
  createProject: async (name, extra = {}) => {
    const data = await request("/api/booking/projects", "POST", {
      name,
      ...extra,
    });
    set((state) => ({ projects: [...state.projects, data.item] }));
    return data.item;
  },

  // Deletes the project with its shows, venue selection, mails and member
  // access (the server cascades; the store drops them here too).
  deleteProject: async (id) => {
    await request(`/api/booking/projects/${id}`, "DELETE");
    set((state) => ({
      projects: state.projects.filter((p) => p.id !== id),
      shows: state.shows.filter((s) => s.project_id !== id),
      projectMembers: state.projectMembers.filter((m) => m.project_id !== id),
      projectVenues: state.projectVenues.filter((v) => v.project_id !== id),
    }));
    pingWorkspaceChange();
  },

  renameProject: (id, name) =>
    patchRow(set, get, "projects", "projects", id, { name }),

  // Any project fields at once (name, start_date, end_date) — the timeline's
  // project popover and the Zeitraum in the project overview.
  updateProject: (id, updates) =>
    patchRow(set, get, "projects", "projects", id, updates),

  setProjectTerritories: (id, territories) =>
    patchRow(set, get, "projects", "projects", id, { territories }),

  // Booking › Auswahl: the venues switched on in Alle Clubs.
  setProjectSelectedVenues: (id, selected_venues) =>
    patchRow(set, get, "projects", "projects", id, { selected_venues }),

  // Booking › Auswahl: Status / Feedback / Kommentar of one venue in one
  // project. Applied locally at once, replaced by the server's row on
  // success, rolled back on failure.
  updateProjectVenue: async (projectId, venueId, updates) => {
    const previous = get().projectVenues;
    const match = (row) =>
      row.project_id === projectId && row.venue_id === venueId;
    const current = previous.find(match) || {
      project_id: projectId,
      venue_id: venueId,
      status: "nicht_angeschrieben",
      contacted_on: null,
      feedback: null,
      comment: null,
    };
    const put = (row) =>
      set((state) => ({
        projectVenues: [...state.projectVenues.filter((r) => !match(r)), row],
      }));
    put({ ...current, ...updates });
    try {
      const data = await request(
        `/api/booking/projects/${projectId}/venues/${venueId}`,
        "PUT",
        updates,
      );
      put(data.item);
      return data.item;
    } catch (error) {
      set({ projectVenues: previous });
      throw error;
    }
  },

  // A new gig arrives together with its own (empty) venue — or, with
  // venueId (Booking › Auswahl "Zusage"), plays that existing venue.
  createShow: async (projectId, showDate, venueId) => {
    const data = await request("/api/booking/shows", "POST", {
      project_id: projectId,
      show_date: showDate,
      ...(venueId ? { venue_id: venueId } : {}),
    });
    set((state) => ({
      shows: [...state.shows, data.item],
      venues: data.venue ? [...state.venues, data.venue] : state.venues,
    }));
    return data.item;
  },

  deleteShow: async (id) => {
    await request(`/api/booking/shows/${id}`, "DELETE");
    set((state) => ({ shows: state.shows.filter((s) => s.id !== id) }));
  },

  // Venues / Festivals "+ Neu": fields = { name, country, city, kind, … }.
  createVenue: async (fields) => {
    const data = await request("/api/booking/venues", "POST", fields);
    set((state) => ({ venues: [...state.venues, data.item] }));
    return data.item;
  },

  deleteVenue: async (id) => {
    await request(`/api/booking/venues/${id}`, "DELETE");
    set((state) => ({ venues: state.venues.filter((v) => v.id !== id) }));
  },

  // Venues / Festivals › Tags. A new tag goes to the end of the row.
  createVenueTag: async (fields) => {
    const position =
      Math.max(-1, ...get().venueTags.map((t) => t.position ?? 0)) + 1;
    const data = await request("/api/booking/venue-tags", "POST", {
      ...fields,
      position,
    });
    set((state) => ({ venueTags: [...state.venueTags, data.item] }));
    return data.item;
  },

  updateVenueTag: (id, updates) =>
    patchRow(set, get, "venueTags", "venue-tags", id, updates),

  // The server strips the tag from every venue (trigger); mirror that here.
  deleteVenueTag: async (id) => {
    await request(`/api/booking/venue-tags/${id}`, "DELETE");
    set((state) => ({
      venueTags: state.venueTags.filter((t) => t.id !== id),
      venues: state.venues.map((v) =>
        v.tag_ids?.includes(id)
          ? { ...v, tag_ids: v.tag_ids.filter((t) => t !== id) }
          : v,
      ),
    }));
  },

  // Tag column: puts the tag on the venue or takes it off.
  toggleVenueTag: (venueId, tagId) => {
    const venue = get().venues.find((v) => v.id === venueId);
    const current = venue?.tag_ids || [];
    const tag_ids = current.includes(tagId)
      ? current.filter((t) => t !== tagId)
      : [...current, tagId];
    return patchRow(set, get, "venues", "venues", venueId, { tag_ids });
  },

  setProjectMember: async (projectId, userId, member) => {
    const previous = get().projectMembers;
    set({
      projectMembers: member
        ? [...previous, { project_id: projectId, user_id: userId }]
        : previous.filter(
            (m) => !(m.project_id === projectId && m.user_id === userId),
          ),
    });
    try {
      const response = await fetch("/api/booking/members", {
        method: member ? "POST" : "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ project_id: projectId, user_id: userId }),
      });
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.error?.message || "Speichern fehlgeschlagen");
      }
      pingWorkspaceChange();
    } catch (error) {
      set({ projectMembers: previous });
      throw error;
    }
  },
}));

// Only the edited row is rolled back, so a failed save never undoes other
// edits made in the meantime.
async function patchRow(set, get, key, endpoint, id, updates) {
  const previousRow = get()[key].find((row) => row.id === id);
  const replaceRow = (next) =>
    set((state) => ({
      [key]: state[key].map((row) => (row.id === id ? next : row)),
    }));
  replaceRow({ ...previousRow, ...updates });
  try {
    const response = await fetch(`/api/booking/${endpoint}/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(updates),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(data.error?.message || "Speichern fehlgeschlagen");
    }
    replaceRow(data.item);
    pingWorkspaceChange();
    return data.item;
  } catch (error) {
    replaceRow(previousRow);
    throw error;
  }
}

async function request(url, method, body) {
  const response = await fetch(url, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  // Every successful write tells the workspace's other clients to refetch.
  if (response.status === 204) {
    pingWorkspaceChange();
    return null;
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error?.message || "Speichern fehlgeschlagen");
  }
  if (method !== "GET") pingWorkspaceChange();
  return data;
}

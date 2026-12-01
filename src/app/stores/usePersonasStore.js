import { create } from "zustand";

// Booking › Persona: the workspace's contact list (several thousand rows).
// Kept out of /api/booking so the Booking start stays light; loaded the
// first time the Persona view opens, per workspace. Every later opening shows
// the cached list at once and refreshes it in the background, so imports and
// edits made elsewhere show up without a page reload.
export const usePersonasStore = create((set, get) => ({
  // *** VARIABLES ***
  personas: [],
  workspaceId: null, // whose personas are loaded
  loaded: false,
  loading: false,
  error: null,

  // *** FUNCTIONS/HANDLERS ***
  ensurePersonas: async (workspaceId) => {
    const state = get();
    if (state.loading) return;
    const cached = state.loaded && state.workspaceId === workspaceId;
    // Another workspace's list must not show while this one loads.
    if (cached) set({ loading: true });
    else set({ personas: [], loaded: false, loading: true, error: null });
    try {
      const response = await fetch("/api/booking/personas");
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(
          data.error?.message || "Personas konnten nicht geladen werden",
        );
      }
      set({
        personas: data.items || [],
        workspaceId,
        loaded: true,
        loading: false,
      });
    } catch (error) {
      // A failed background refresh keeps the cached list.
      set(
        cached ? { loading: false } : { error: error.message, loading: false },
      );
    }
  },

  // Applied locally at once, replaced by the server's row, rolled back on
  // failure.
  updatePersona: async (id, updates) => {
    const previous = get().personas.find((p) => p.id === id);
    const replace = (next) =>
      set((state) => ({
        personas: state.personas.map((p) => (p.id === id ? next : p)),
      }));
    replace({ ...previous, ...updates });
    try {
      const data = await request(
        `/api/booking/personas/${id}`,
        "PATCH",
        updates,
      );
      replace(data.item);
      return data.item;
    } catch (error) {
      replace(previous);
      throw error;
    }
  },

  createPersona: async (fields) => {
    const data = await request("/api/booking/personas", "POST", fields);
    set((state) => ({ personas: [data.item, ...state.personas] }));
    return data.item;
  },

  deletePersona: async (id) => {
    await request(`/api/booking/personas/${id}`, "DELETE");
    set((state) => ({ personas: state.personas.filter((p) => p.id !== id) }));
  },
}));

async function request(url, method, body) {
  const response = await fetch(url, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (response.status === 204) return null;
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error?.message || "Speichern fehlgeschlagen");
  }
  return data;
}

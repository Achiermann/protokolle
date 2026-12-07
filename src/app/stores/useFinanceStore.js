import { create } from "zustand";
import { shareInflight } from "@/lib/shareInflight";
import { pingWorkspaceChange } from "@/db/supabase-browser";
import { cacheScope, readStoreCache, writeStoreCache } from "@/lib/storeCache";
import { useAuthStore } from "./useAuthStore";

// Cache scope: the signed-in user × active workspace (see lib/storeCache).
const scope = () => cacheScope(useAuthStore.getState());

const fromResponse = (data) => ({
  projects: data.projects || [],
  entries: data.entries || [],
  currency: data.currency || "CHF",
  territories: data.territories || [],
});

// Client source of truth for Finanzen › Projektbuchhaltung: the workspace's
// bookkeeping projects and all their Buchungen, from /api/finance.
export const useFinanceStore = create((set, get) => ({
  // *** VARIABLES ***
  projects: [],
  entries: [],
  // Übersicht's display currency (the workspace's; projects have their own).
  currency: "CHF",
  // Territorien Schweiz (Einstellungen › Workspace): [] = all cantons.
  territories: [],
  loaded: false,
  loadedAt: 0,
  loading: false,
  error: null,

  // *** FUNCTIONS/HANDLERS ***
  fetchFinance: async ({ silent = false } = {}) => {
    if (!silent) set({ loading: true, error: null });
    try {
      const response = await fetch("/api/finance");
      if (!response.ok) throw new Error("Failed to fetch finance data");
      const data = await response.json();
      set({
        ...fromResponse(data),
        loaded: true,
        loadedAt: Date.now(),
        loading: false,
      });
      writeStoreCache("finance", scope(), data);
    } catch (error) {
      if (silent) return;
      set({ error: error.message, loading: false });
    }
  },

  // Spinner only on the first ever load; afterwards revalidate silently —
  // always, since Booking / Timeline projects show up here too (created a
  // moment ago in another app of this tab).
  ensureFinance: shareInflight(() => {
    if (!get().loaded) {
      const cached = readStoreCache("finance", scope());
      if (cached) set({ ...fromResponse(cached), loaded: true });
    }
    return get().fetchFinance({ silent: get().loaded });
  }),

  // Wechselkurse (units per 1 CHF) for the display currency; null until
  // loaded. Fetched once per tab and again after 12 hours.
  rates: null,
  ratesDate: null,
  ratesAt: 0,
  ensureRates: shareInflight(async () => {
    if (get().rates && Date.now() - get().ratesAt < 12 * 60 * 60 * 1000) return;
    const response = await fetch("/api/finance/rates");
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(data.error?.message || "Wechselkurse nicht verfügbar");
    }
    set({ rates: data.rates, ratesDate: data.date, ratesAt: Date.now() });
  }),

  setOverviewCurrency: async (currency) => {
    const before = get().currency;
    set({ currency });
    try {
      await request("/api/finance/settings", "PATCH", { currency });
    } catch (error) {
      set({ currency: before });
      throw error;
    }
  },

  setTerritories: async (territories) => {
    const before = get().territories;
    set({ territories });
    try {
      await request("/api/finance/settings", "PATCH", { territories });
    } catch (error) {
      set({ territories: before });
      throw error;
    }
  },

  // Projekteinstellungen › Art: moves the project to Booking or Timeline as
  // its Art needs (migration 0059); `period` only for a Finanzen-only one.
  setProjectKind: async (id, kind, period = {}) => {
    await request(`/api/finance/projects/${id}/kind`, "POST", {
      kind,
      ...period,
    });
    await get().fetchFinance({ silent: true });
  },

  createProject: async (name) => {
    const data = await request("/api/finance/projects", "POST", { name });
    set((state) => ({ projects: [...state.projects, data.item] }));
    return data.item;
  },

  updateProject: (id, updates) => patchRow(set, get, "projects", id, updates),

  deleteProject: async (id) => {
    await request(`/api/finance/projects/${id}`, "DELETE");
    set((state) => ({
      projects: state.projects.filter((p) => p.id !== id),
      entries: state.entries.filter((e) => e.project_id !== id),
    }));
  },

  // fields: { project_id, entry_date, receipt_no, … }
  createEntry: async (fields) => {
    const data = await request("/api/finance/entries", "POST", fields);
    set((state) => ({ entries: [...state.entries, data.item] }));
    return data.item;
  },

  updateEntry: (id, updates) => patchRow(set, get, "entries", id, updates),

  deleteEntry: async (id) => {
    await request(`/api/finance/entries/${id}`, "DELETE");
    set((state) => ({ entries: state.entries.filter((e) => e.id !== id) }));
  },
}));

// Inline edits: applied locally at once, replaced by the server's row on
// success, rolled back on failure.
async function patchRow(set, get, key, id, updates) {
  const previousRow = get()[key].find((row) => row.id === id);
  const replaceRow = (next) =>
    set((state) => ({
      [key]: state[key].map((row) => (row.id === id ? next : row)),
    }));
  replaceRow({ ...previousRow, ...updates });
  try {
    const data = await request(`/api/finance/${key}/${id}`, "PATCH", updates);
    replaceRow(data.item);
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
  pingWorkspaceChange();
  return data;
}

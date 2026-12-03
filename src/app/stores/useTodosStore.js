import { create } from "zustand";
import { shareInflight } from "@/lib/shareInflight";
import { pingWorkspaceChange } from "@/db/supabase-browser";
import { cacheScope, readStoreCache, writeStoreCache } from "@/lib/storeCache";
import { useAuthStore } from "./useAuthStore";

// Cache scope: the signed-in user × active workspace (see lib/storeCache).
const scope = () => cacheScope(useAuthStore.getState());

// Client source of truth for todos. Mirrors useEntriesStore: todos are fetched
// from /api/todos (scoped to the active workspace by cookie) and cached here.
// The table is authoritative for `done` and `comment`; entry notes only seed
// new todos via the /todo marker, parsed server-side on entry save.
export const useTodosStore = create((set, get) => ({
  // *** VARIABLES ***
  todos: [],
  loaded: false,
  loading: false,
  error: null,

  // *** FUNCTIONS/HANDLERS ***
  // Pass { silent: true } for background revalidation: updates data in place
  // without flipping `loading`, and keeps the cache on a failed background fetch.
  fetchTodos: async ({ silent = false } = {}) => {
    if (!silent) set({ loading: true, error: null });
    try {
      const response = await fetch("/api/todos");
      if (!response.ok) {
        throw new Error("Failed to fetch todos");
      }
      const data = await response.json();
      set({ todos: data.items || [], loaded: true, loading: false });
      writeStoreCache("todos", scope(), data.items || []);
    } catch (error) {
      if (silent) return;
      set({ error: error.message, loading: false });
    }
  },

  // Spinner only on the first ever load; afterwards revalidate silently.
  // The last known list (this or an earlier page load) shows at once.
  ensureTodos: shareInflight(() => {
    if (!get().loaded) {
      const cached = readStoreCache("todos", scope());
      if (cached) set({ todos: cached, loaded: true });
    }
    if (get().loaded) {
      return get().fetchTodos({ silent: true });
    }
    return get().fetchTodos();
  }),

  // Clear the cache when switching workspace (todos are scoped per workspace).
  resetTodos: () =>
    set({ todos: [], loaded: false, loading: false, error: null }),

  // Create standalone todos (no linked traktandum) — one row per assignee.
  addTodo: async (todo) => {
    set({ error: null });
    try {
      const response = await fetch("/api/todos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(todo),
      });
      if (!response.ok) {
        throw new Error("Failed to create todo");
      }
      const data = await response.json();
      const items = data.items || [];
      set((state) => ({ todos: [...items, ...state.todos] }));
      pingWorkspaceChange();
      return items;
    } catch (error) {
      set({ error: error.message });
      throw error;
    }
  },

  deleteTodo: async (id) => {
    set({ error: null });
    try {
      const response = await fetch(`/api/todos/${id}`, { method: "DELETE" });
      if (!response.ok) {
        throw new Error("Failed to delete todo");
      }
      set((state) => ({
        todos: state.todos.filter((todo) => todo.id !== id),
      }));
      pingWorkspaceChange();
    } catch (error) {
      set({ error: error.message });
      throw error;
    }
  },

  // Update done / comment. The row is returned shaped (with topic/entry_title).
  updateTodo: async (id, updates) => {
    set({ error: null });
    try {
      const response = await fetch(`/api/todos/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(updates),
      });
      if (!response.ok) {
        throw new Error("Failed to update todo");
      }
      const data = await response.json();
      // `added`: copies for further people picked in the edit form.
      set((state) => ({
        todos: [
          ...(data.added || []),
          ...state.todos.map((todo) => (todo.id === id ? data.item : todo)),
        ],
      }));
      pingWorkspaceChange();
      return data.item;
    } catch (error) {
      set({ error: error.message });
      throw error;
    }
  },
}));

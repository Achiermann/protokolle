import { create } from "zustand";
import { useBookingStore } from "./useBookingStore";
import { pingWorkspaceChange } from "@/db/supabase-browser";

// Booking › Mailout: Mail-Vorlagen of the workspace and the user's own
// connected mailbox. Loaded on demand (Sidebar › Mailout, Neues Mailout).
export const useMailoutStore = create((set, get) => ({
  // *** VARIABLES ***
  templates: [],
  templatesLoaded: false,
  // { email, from_name, imap_host, imap_port, imap_secure, username,
  //   drafts_folder } or null when no mailbox is connected.
  account: null,
  accountLoaded: false,
  // Booking › Auswahl: what the mailbox says per project × venue —
  // { project_id, venue_id, sent_at, sent_count, reply_at, reply_from,
  //   reply_subject, reply_text, reply_seen_at } (booking_venue_mail rows).
  venueMail: [],
  // Projects already read back from the mailbox in this page load.
  syncedProjects: [],

  // *** FUNCTIONS/HANDLERS ***
  ensureTemplates: async () => {
    if (get().templatesLoaded) return;
    const data = await request("/api/booking/mail-templates", "GET");
    set({ templates: data.items || [], templatesLoaded: true });
  },

  createTemplate: async (fields) => {
    const data = await request("/api/booking/mail-templates", "POST", fields);
    set((state) => ({ templates: [...state.templates, data.item] }));
    return data.item;
  },

  updateTemplate: async (id, updates) => {
    const data = await request(
      `/api/booking/mail-templates/${id}`,
      "PATCH",
      updates,
    );
    set((state) => ({
      templates: state.templates.map((t) => (t.id === id ? data.item : t)),
    }));
    return data.item;
  },

  deleteTemplate: async (id) => {
    await request(`/api/booking/mail-templates/${id}`, "DELETE");
    set((state) => ({
      templates: state.templates.filter((t) => t.id !== id),
    }));
  },

  ensureAccount: async () => {
    if (get().accountLoaded) return;
    const data = await request("/api/booking/mail-account", "GET");
    set({ account: data.account, accountLoaded: true });
  },

  saveAccount: async (fields) => {
    const data = await request("/api/booking/mail-account", "PUT", fields);
    set({ account: data.account, accountLoaded: true });
    return data.account;
  },

  disconnectAccount: async () => {
    await request("/api/booking/mail-account", "DELETE");
    set({ account: null });
  },

  // mode "draft" (Entwürfe) | "send" (Jetzt senden); overrides = mails
  // edited in the preview: { [venueId]: { subject, body_html } }.
  // → { created | sent, skipped, failed, folder }
  createDrafts: (projectId, templateId, venueIds, options = {}) =>
    request("/api/booking/mailout", "POST", {
      project_id: projectId,
      template_id: templateId,
      venue_ids: venueIds,
      mode: options.mode || "draft",
      overrides: options.overrides || {},
    }),

  // Reads Sent / inbox for the project's Mailout venues (once per page load;
  // a refresh syncs again). Status changes go straight into the booking
  // store's projectVenues.
  // force: sync again although done in this page load (after sending).
  syncProject: async (projectId, { force = false } = {}) => {
    if (!force && get().syncedProjects.includes(projectId)) return;
    set((state) => ({
      syncedProjects: [
        ...state.syncedProjects.filter((id) => id !== projectId),
        projectId,
      ],
    }));
    const data = await request("/api/booking/mail-sync", "POST", {
      project_id: projectId,
    });
    set((state) => ({
      venueMail: [
        ...state.venueMail.filter((r) => r.project_id !== projectId),
        ...(data.mail || []),
      ],
    }));
    const changed = data.projectVenues || [];
    // New statuses from the mailbox: the others' Auswahl should show them.
    if (changed.length) pingWorkspaceChange();
    if (changed.length) {
      const key = (r) => `${r.project_id}:${r.venue_id}`;
      const keys = new Set(changed.map(key));
      useBookingStore.setState((state) => ({
        projectVenues: [
          ...state.projectVenues.filter((r) => !keys.has(key(r))),
          ...changed,
        ],
      }));
    }
  },

  // The venue's reply was read (its info box in Auswahl was opened): it
  // leaves Dashboard › Neue Mitteilungen. Fire and forget.
  markReplySeen: (projectId, venueId) => {
    const row = get().venueMail.find(
      (r) => r.project_id === projectId && r.venue_id === venueId,
    );
    if (
      !row?.reply_at ||
      (row.reply_seen_at &&
        Date.parse(row.reply_seen_at) >= Date.parse(row.reply_at))
    )
      return;
    const now = new Date().toISOString();
    set((state) => ({
      venueMail: state.venueMail.map((r) =>
        r === row ? { ...r, reply_seen_at: now } : r,
      ),
    }));
    request("/api/dashboard", "POST", {
      kind: "reply",
      project_id: projectId,
      venue_id: venueId,
    }).catch(() => {});
  },

  resetMailout: () =>
    set({
      templates: [],
      templatesLoaded: false,
      account: null,
      accountLoaded: false,
      venueMail: [],
      syncedProjects: [],
    }),
}));

async function request(url, method, body) {
  const response = await fetch(url, {
    method,
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  if (response.status === 204) return null;
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error?.message || "Anfrage fehlgeschlagen");
  }
  return data;
}

// Uploads an image for a template → its public URL.
export async function uploadMailImage(file) {
  const form = new FormData();
  form.append("file", file);
  const response = await fetch("/api/booking/mail-images", {
    method: "POST",
    body: form,
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error?.message || "Upload fehlgeschlagen");
  }
  return data.url;
}

// Venues / Festivals are shared by every workspace (migration 0050):
// booking_venues holds the facts about a place, booking_venue_workspace what
// one workspace keeps about it for itself. The client still sees one venue
// object — these helpers merge the two on the way out and split an edit on
// the way in.

// Columns of booking_venue_workspace, with the values a venue has in a
// workspace that never edited them.
export const VENUE_WORKSPACE_DEFAULTS = {
  status: null,
  history: null,
  notes: null,
  relevant: true,
  tag_ids: [],
};
const WORKSPACE_FIELDS = Object.keys(VENUE_WORKSPACE_DEFAULTS);

// One venue as the client knows it: shared row + this workspace's values.
export function mergeVenue(venue, own) {
  const merged = { ...venue, ...VENUE_WORKSPACE_DEFAULTS };
  if (own) for (const f of WORKSPACE_FIELDS) merged[f] = own[f];
  return merged;
}

// Splits validated venue updates into { shared, own }.
export function splitVenueUpdates(updates) {
  const shared = {};
  const own = {};
  for (const [key, value] of Object.entries(updates)) {
    (WORKSPACE_FIELDS.includes(key) ? own : shared)[key] = value;
  }
  return { shared, own };
}

// Writes this workspace's values of a venue (creates the row on first edit)
// and returns the stored row.
export async function saveOwnVenueFields(db, workspaceId, venueId, own) {
  const { data, error } = await db
    .from("booking_venue_workspace")
    .upsert([{ workspace_id: workspaceId, venue_id: venueId, ...own }], {
      onConflict: "workspace_id,venue_id",
    })
    .select("*")
    .single();
  if (error) throw error;
  return data;
}

// This workspace's row for one venue, or null.
export async function loadOwnVenueFields(db, workspaceId, venueId) {
  const { data, error } = await db
    .from("booking_venue_workspace")
    .select("*")
    .eq("workspace_id", workspaceId)
    .eq("venue_id", venueId)
    .maybeSingle();
  if (error) throw error;
  return data;
}

import { VENUE_TAG_COLORS } from "@/lib/bookingFields";

// Shared by POST /api/booking/venue-tags and PATCH /api/booking/venue-tags/:id:
// name (non-empty, max 40 chars), color (a VENUE_TAG_COLORS key), position.
// Returns { updates } or { error } (a German message for the toast).
export function validateTagBody(body) {
  const updates = {};
  if ("name" in body) {
    if (typeof body.name !== "string" || !body.name.trim()) {
      return { error: "Tag-Name darf nicht leer sein" };
    }
    updates.name = body.name.trim().slice(0, 40);
  }
  if ("color" in body) {
    if (!VENUE_TAG_COLORS.some((c) => c.key === body.color)) {
      return { error: "Ungültige Farbe" };
    }
    updates.color = body.color;
  }
  if ("position" in body) {
    if (!Number.isInteger(body.position)) {
      return { error: "position must be an integer" };
    }
    updates.position = body.position;
  }
  return { updates };
}

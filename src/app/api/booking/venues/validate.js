import { pickTextFields } from "@/lib/bookingApi";
import {
  VENUE_KINDS,
  VENUE_REGIONS,
  VENUE_TEXT_FIELDS,
} from "@/lib/bookingFields";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Shared by POST /api/booking/venues and PATCH /api/booking/venues/:id:
// whitelists and checks the venue fields of a request body.
// Returns { updates } or { error } (a German message for the toast).
export function validateVenueBody(body) {
  const { updates, error } = pickTextFields(body, VENUE_TEXT_FIELDS);
  if (error) return { error };
  if ("name" in updates && !updates.name) {
    return { error: "Name darf nicht leer sein" };
  }
  // relevant: true (Ja) / false (Nein) — the one non-text field.
  if ("relevant" in body) {
    if (typeof body.relevant !== "boolean") {
      return { error: "relevant must be boolean" };
    }
    updates.relevant = body.relevant;
  }
  // Geschlecht of the contact (Mailout › Anrede): M / W / D, or null.
  if ("contact_gender" in body) {
    if (![null, "M", "W", "D"].includes(body.contact_gender)) {
      return { error: "Ungültiges Geschlecht" };
    }
    updates.contact_gender = body.contact_gender;
  }
  // Tags (booking_venue_tags ids) the venue carries — any number, no repeats.
  if ("tag_ids" in body) {
    const ids = body.tag_ids;
    if (
      !Array.isArray(ids) ||
      !ids.every((id) => typeof id === "string" && UUID.test(id))
    ) {
      return { error: "Ungültige Tags" };
    }
    updates.tag_ids = [...new Set(ids)];
  }
  if ("country" in updates) {
    updates.country = updates.country?.toUpperCase() || null;
    if (!/^[A-Z]{2}$/.test(updates.country || "")) {
      return { error: "Ungültiges Land" };
    }
  }
  if ("kind" in updates && !VENUE_KINDS.some((k) => k.key === updates.kind)) {
    return { error: "Ungültige Art" };
  }
  // Region (Kanton, Bundesland, …): one of the known values — of the new
  // country when it changes in the same request, else of any country.
  if ("canton" in updates && updates.canton !== null) {
    const allowed = updates.country
      ? VENUE_REGIONS[updates.country]?.values || []
      : Object.values(VENUE_REGIONS).flatMap((r) => r.values);
    if (!allowed.includes(updates.canton)) {
      return { error: "Ungültige Region" };
    }
  }
  return { updates };
}

// Shared checks for persona writes; normalises `country` in place.
// Returns an error message, or null when the fields are fine.
export function validatePersona(updates) {
  if ("country" in updates && updates.country !== null) {
    updates.country = updates.country.toUpperCase();
    if (!/^[A-Z]{2}$/.test(updates.country)) return "Ungültiges Land";
  }
  return null;
}

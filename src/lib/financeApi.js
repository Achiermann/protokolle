import { isIsoDate, pickTextFields } from "@/lib/bookingApi";

// Shared validation for the /api/finance/* write routes (Finanzen ›
// Projektbuchhaltung). Authorization is RLS's job: admins only.

const ENTRY_TEXT_FIELDS = [
  "receipt_no",
  "description",
  "counterparty",
  "category",
  "account",
  "advanced_by",
  "note",
];

// Projektbuchhaltung's display currencies; amounts are stored in CHF.
export const CURRENCIES = ["CHF", "EUR", "GBP", "USD"];

// A money value: number or numeric string, rounded to Rappen.
export const toAmount = (value) => {
  const n = typeof value === "string" ? Number(value) : value;
  if (typeof n !== "number" || !Number.isFinite(n)) return null;
  return Math.round(n * 100) / 100;
};

// Whitelisted Buchung fields from a request body → { updates } or { error }.
export function validateEntryBody(body) {
  const { updates, error } = pickTextFields(body, ENTRY_TEXT_FIELDS);
  if (error) return { error };

  if ("entry_date" in body) {
    if (!isIsoDate(body.entry_date)) return { error: "Ungültiges Datum" };
    updates.entry_date = body.entry_date;
  }
  // Bezahlt am: a date, or null = still open.
  if ("paid_on" in body) {
    if (body.paid_on !== null && !isIsoDate(body.paid_on)) {
      return { error: "Ungültiges Zahlungsdatum" };
    }
    updates.paid_on = body.paid_on;
  }
  if ("direction" in body) {
    if (body.direction !== "in" && body.direction !== "out") {
      return { error: "Ungültige Buchungsart" };
    }
    updates.direction = body.direction;
  }
  if ("amount" in body) {
    const amount = toAmount(body.amount);
    if (amount === null || amount < 0 || amount > 9999999999) {
      return { error: "Ungültiger Betrag" };
    }
    updates.amount = amount;
  }
  return { updates };
}

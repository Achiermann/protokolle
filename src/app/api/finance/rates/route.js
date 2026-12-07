import { NextResponse } from "next/server";
import { bookingContext, jsonError } from "@/lib/bookingApi";
import { CURRENCIES } from "@/lib/financeApi";

// GET /api/finance/rates — { date, rates: { CHF: 1, EUR, GBP, USD } }:
// units of each currency per 1 CHF, the ECB reference rate of the day (via
// Frankfurter, free, no key). Kept per server instance for 12 hours, so
// Projektbuchhaltung asks the source about once a day.

const SOURCE = `https://api.frankfurter.dev/v1/latest?base=CHF&symbols=${CURRENCIES.filter((c) => c !== "CHF").join(",")}`;
const MAX_AGE = 12 * 60 * 60 * 1000;

let cached = null; // { at, body }

export async function GET() {
  try {
    const ctx = await bookingContext();
    if (ctx.error) return ctx.error;

    if (!cached || Date.now() - cached.at > MAX_AGE) {
      const response = await fetch(SOURCE, { cache: "no-store" });
      if (!response.ok) throw new Error(`Kursquelle: ${response.status}`);
      const data = await response.json();
      const rates = { CHF: 1 };
      for (const c of CURRENCIES) {
        if (c === "CHF") continue;
        const rate = Number(data.rates?.[c]);
        if (!Number.isFinite(rate) || rate <= 0) {
          throw new Error(`Kein Kurs für ${c}`);
        }
        rates[c] = rate;
      }
      cached = { at: Date.now(), body: { date: data.date, rates } };
    }
    return NextResponse.json(cached.body);
  } catch (error) {
    // An older rate is better than none.
    if (cached) return NextResponse.json(cached.body);
    return jsonError(
      502,
      "RATES_ERROR",
      error.message || "Wechselkurse nicht verfügbar",
    );
  }
}

// Single source of truth for Förderstellen (Sparte Musik, Pop/Rock/Jazz).
// Each Förderstelle lists what it funds, as Förderbereiche, and the
// Eingabefristen for them. Usually one schedule covers all its Förderbereiche;
// a Förderstelle with different schedules per Förderbereich (Pro Helvetia)
// has one entry per schedule in `fristen`. Open schedules ("laufend") carry
// the required lead time: `eingabe` (shown) and `leadDays` (for "Eignet sich
// für"). A schedule may carry its own sourceUrl.
// Re-verify each source annually and bump `verifiedAt`; the Eingabefristen
// UI shows the oldest verifiedAt as "Stand".

const ZH_FEB_MAY_SEP_NOV = [
  { month: 2, day: 1 },
  { month: 5, day: 1 },
  { month: 9, day: 1 },
  { month: 11, day: 1 },
];

const WINTERTHUR_JAN_MAY_SEP_15 = [
  { month: 1, day: 15 },
  { month: 5, day: 15 },
  { month: 9, day: 15 },
];

const PROHELVETIA_MAR_SEP = [
  { month: 3, day: 1 },
  { month: 9, day: 1 },
];

// Schwyz publishes a fresh deadline calendar each year — extend annually.
// 2027 as published on sz.ch (checked 2026-12-07; the Kanton lists
// 1. Januar 2027, although it's a holiday).
const SCHWYZ_DEADLINES = [
  "2026-01-02",
  "2026-03-06",
  "2026-06-05",
  "2026-08-14",
  "2026-10-23",
  "2027-01-01",
  "2027-03-05",
  "2027-05-21",
  "2027-08-27",
  "2027-10-22",
];

// Stiftung Pro Innerrhoden (via Kulturamt Appenzell I.Rh.): the Stiftungsrat
// meets about four times a year (meist Februar, Juni, September, November);
// the Kulturamt publishes each year's Eingabetermine on ai.ch — extend
// annually. 2026 as published; 2027 not out yet (checked 2026-12-07).
const PRO_INNERRHODEN_DEADLINES = [
  "2026-02-20",
  "2026-05-08",
  "2026-08-14",
  "2026-10-30",
];

// Aargauer Kuratorium, Sparte JazzPop+: Eingabetermine as published on
// aargauerkuratorium.ch/termine/jazz-pop (only upcoming ones are listed;
// checked 2026-12-07) — "Verfallfristen", extend annually.
const AARGAU_DEADLINES = ["2027-01-10", "2027-05-10", "2027-09-10"];

// Kanton Appenzell Ausserrhoden: Gesuche ab CHF 10'000 go in at two
// Stichtage, "jeweils Ende Februar und Ende August" (no years given — the
// same every year).
const AUSSERRHODEN_FEB_AUG = [
  { month: 2, day: 28 },
  { month: 8, day: 31 },
];

const INLAND = "Konzerttournee Inland";
const AUSLAND = "Konzerttournee Ausland";
const TONTRAEGER = "Tonträgerproduktion";
const PROMOTION = "Promotion und Diffusion";

export const SOURCES = [
  {
    // Merkblatt Musik (Stand 1.1.2026): Projektbeiträge for Zürcher
    // Musikschaffende in all genres; "Im Zentrum … steht der Konzertauftritt
    // selbst – jedoch unter Berücksichtigung des gesamten Kreationsprozesses
    // (vom Musikvideo … bis hin zur Vermittlung)". Concerts need confirmed
    // dates; no restriction to Switzerland ("international sichtbar"). No
    // stand-alone recording funding. (Mehrjährige Förderung Gruppen: next
    // call for 2030–32, not a project deadline — left out.)
    sourceUrl:
      "https://www.zh.ch/de/sport-kultur/kultur/kulturfoerderung/kulturschaffende-projekte/musik.html",
    förderstelle: "Kanton Zürich",
    kanton: "Zürich",
    stadt: null,
    verifiedAt: "2026-12-07",
    fristen: [
      {
        förderbereiche: [INLAND, AUSLAND],
        deadlines: { type: "annual", monthDays: ZH_FEB_MAY_SEP_NOV },
      },
    ],
  },
  {
    // Richtlinien Musik + Merkblatt 2027: concerts in Winterthur, Tourneen
    // (mind. 3 Konzerte ausserhalb Winterthurs) and Musikproduktionen with
    // mind. 3 following concerts (incl. Promotion; no pure audio
    // productions). One set of Stichtage for all.
    sourceUrl:
      "https://stadt.winterthur.ch/themen/leben-in-winterthur/kultur/kulturfoerderung/projektfoerderung",
    förderstelle: "Stadt Winterthur",
    kanton: "Zürich",
    stadt: "Winterthur",
    verifiedAt: "2026-12-07",
    fristen: [
      {
        förderbereiche: [INLAND, AUSLAND, TONTRAEGER, PROMOTION],
        deadlines: { type: "annual", monthDays: WINTERTHUR_JAN_MAY_SEP_15 },
      },
    ],
  },
  {
    // Jazz/Rock/Pop: Live-Beitrag ("Konzerte … im In- und Ausland") and
    // Musikproduktionsbeitrag (Produktion bis Promotion), same four dates.
    // From 2027 Gesuche only via «Mein Konto» (AGOV).
    sourceUrl:
      "https://www.stadt-zuerich.ch/de/stadtleben/kultur/kultur-foerdern/uebersicht-foerdermassnahmen/live-beitrag-jazz-rock-pop.html",
    förderstelle: "Stadt Zürich",
    kanton: "Zürich",
    stadt: "Zürich",
    verifiedAt: "2026-12-07",
    fristen: [
      {
        förderbereiche: [INLAND, AUSLAND, TONTRAEGER, PROMOTION],
        deadlines: { type: "annual", monthDays: ZH_FEB_MAY_SEP_NOV },
      },
    ],
  },
  {
    // Richtlinien Kulturkommission (Stand 16.09.2026), Musik:
    // "Konzerte/Tourneeförderung, Kompositionen, Produktionen".
    // Transport-/Reisekosten are excluded — hence no tours abroad.
    sourceUrl:
      "https://www.sz.ch/bildungsdepartement/amt-fuer-kultur/kulturfoerderung/beitraege-und-foerderung/beitragsgesuche.html/8756-8758-8802-9466-9471-9923-9992-9993",
    förderstelle: "Kanton Schwyz",
    kanton: "Schwyz",
    stadt: null,
    verifiedAt: "2026-12-07",
    fristen: [
      {
        förderbereiche: [INLAND, TONTRAEGER],
        deadlines: { type: "fixed", dates: SCHWYZ_DEADLINES },
      },
    ],
  },
  {
    // Richtlinien: Musik is a Schwerpunkt; needs a Bezug zum Kanton and
    // must widen the Kulturangebot vor Ort — hence no tours abroad.
    sourceUrl:
      "https://ai.ch/verwaltung/kommissionen/stiftungsrat-stiftung-pro-innerrhoden",
    förderstelle: "Stiftung Pro Innerrhoden",
    kanton: "Appenzell Innerrhoden",
    stadt: null,
    verifiedAt: "2026-12-07",
    fristen: [
      {
        förderbereiche: [INLAND, TONTRAEGER],
        deadlines: { type: "fixed", dates: PRO_INNERRHODEN_DEADLINES },
      },
    ],
  },
  {
    // Sparte JazzPop+ (Jazz, Pop, Rock, Rap, Metal …), Schwerpunkte
    // "Musik-Produktionsbeitrag sowie die Tourneeförderung": Tourneebeitrag
    // (also tours abroad, e.g. Europa-/Japantourneen 2024–26) and Musik-
    // Produktionsbeitrag (Tonaufnahmen und digitale Veröffentlichungen).
    // Aargau-Bezug: Wohnsitz seit 2 Jahren, insgesamt 15 Jahre, or a
    // besonderer Bezug; nothing retroactive, project only after the Entscheid.
    sourceUrl: "https://www.aargauerkuratorium.ch/termine/jazz-pop",
    förderstelle: "Aargauer Kuratorium",
    kanton: "Aargau",
    stadt: null,
    verifiedAt: "2026-12-07",
    fristen: [
      {
        förderbereiche: [INLAND, AUSLAND, TONTRAEGER, PROMOTION],
        deadlines: { type: "fixed", dates: AARGAU_DEADLINES },
      },
    ],
  },
  {
    // Amt für Kultur, einmalige Projektbeiträge (Kulturkonzept 2025): all
    // Sparten incl. Musik, in the Bereiche Kreation (e.g. eine Komposition)
    // and Verbreitung ("dass ein Werk zum Publikum gelangt, wie … Konzert").
    // Bezug zum Kanton: Projekttragende wohnen/arbeiten in AR, or the project
    // is realised mainly in AR; not gewinnorientiert. No restriction to
    // Switzerland stated. Up to CHF 10'000 any time, at the latest 2 months
    // before the Drucklegung der Werbemittel or the event; from CHF 10'000
    // end of February / end of August. (Werkbeiträge for persons: separately
    // via the Ausserrhodische Kulturstiftung.)
    sourceUrl:
      "https://ar.ch/verwaltung/departement-bildung-und-kultur/amt-fuer-kultur/kulturfoerderung/foerderung/projektbeitraege/",
    förderstelle: "Kanton Appenzell Ausserrhoden",
    kanton: "Appenzell Ausserrhoden",
    stadt: null,
    verifiedAt: "2026-12-08",
    fristen: [
      {
        förderbereiche: [INLAND, AUSLAND, TONTRAEGER],
        deadlines: { type: "open" },
        eingabe: "bis CHF 10'000: 2 Monate vor der Veranstaltung",
        leadDays: 61,
      },
      {
        förderbereiche: [INLAND, AUSLAND, TONTRAEGER],
        deadlines: { type: "annual", monthDays: AUSSERRHODEN_FEB_AUG },
      },
    ],
  },
  {
    // Public concerts in the Migros-Zürich region; no Tonträger, nothing
    // outside the region.
    sourceUrl:
      "https://engagement.migros.ch/de/foerderung-beantragen/kulturprozent-migros-zuerich",
    förderstelle: "Migros Kulturprozent Zürich",
    kanton: "Zürich",
    stadt: null,
    verifiedAt: "2026-12-07",
    fristen: [
      {
        förderbereiche: [INLAND],
        deadlines: { type: "open" },
        eingabe: "6 Wochen vor der Veranstaltung",
        leadDays: 42,
      },
    ],
  },
  {
    // Kreation und Produktion: aktuelle Musik (Tonträger, with a Promotions-
    // und Vertriebskonzept; only for artists Pro Helvetia supported before).
    // Internationale Präsenz: tours abroad (no tours within Switzerland);
    // open all year up to CHF 50'000 — 8 weeks (≤ 25'000) or 4 months ahead;
    // above 50'000 quarterly (1.3./1.6./1.9./1.12.), left out.
    sourceUrl:
      "https://prohelvetia.ch/de/foerderung-finden/kreation-und-produktion-aktuelle-musik/",
    förderstelle: "Pro Helvetia",
    kanton: null,
    stadt: null,
    verifiedAt: "2026-12-07",
    fristen: [
      {
        förderbereiche: [TONTRAEGER, PROMOTION],
        deadlines: { type: "annual", monthDays: PROHELVETIA_MAR_SEP },
      },
      {
        sourceUrl:
          "https://prohelvetia.ch/de/foerderung-finden/internationale-prasenz/",
        förderbereiche: [AUSLAND],
        deadlines: { type: "open" },
        eingabe: "8 Wochen vor Tourneestart (über CHF 25'000: 4 Monate)",
        leadDays: 56,
      },
    ],
  },
  {
    // Förderreglement: Bekanntmachung und Verbreitung; no Tonträger
    // («studiotechnische Aufnahmen … sowie deren Vervielfältigung»).
    sourceUrl: "https://fondation-suisa.ch/de/gesuche/",
    förderstelle: "Fondation SUISA",
    kanton: null,
    stadt: null,
    verifiedAt: "2026-12-07",
    fristen: [
      {
        förderbereiche: [INLAND, AUSLAND, PROMOTION],
        deadlines: { type: "open" },
        eingabe: "3 Monate vor Projektstart",
        leadDays: 91,
      },
    ],
  },
  {
    // Live-Darbietungen und Tourneen (Pop/Rock/Jazz: mind. 6 Auftritte),
    // max. CHF 5000; Audio-/Videoproduktionen excluded.
    sourceUrl:
      "https://www.interpretenstiftung.ch/de/angebote/live-darbietungen-und-tourneen/",
    förderstelle: "Schweizerische Interpretenstiftung SIS",
    kanton: null,
    stadt: null,
    verifiedAt: "2026-12-07",
    fristen: [
      {
        förderbereiche: [INLAND, AUSLAND],
        deadlines: { type: "open" },
        eingabe: "2 Monate vor dem ersten Auftritt",
        leadDays: 61,
      },
    ],
  },
];

function generateDeadlines(spec, today) {
  if (spec.type === "open") return null;
  if (spec.type === "annual") {
    const startYear = parseInt(today.slice(0, 4), 10);
    const result = [];
    for (let y = startYear; y <= startYear + 1; y++) {
      for (const { month, day } of spec.monthDays) {
        const iso = `${y}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
        if (iso >= today) result.push(iso);
      }
    }
    return result.sort();
  }
  if (spec.type === "fixed") {
    return spec.dates.filter((d) => d >= today).sort();
  }
  throw new Error(`Unknown deadline type: ${spec.type}`);
}

function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

const unique = (values) => [...new Set(values)];

const sourceFields = (source, sIdx) => ({
  förderstelle: source.förderstelle,
  kanton: source.kanton,
  stadt: source.stadt,
  source_url: source.sourceUrl,
  verifiedAt: source.verifiedAt,
  sourceIndex: sIdx,
});

// Förderbereiche view: one row per Förderstelle — everything it funds, its
// next fixed Eingabefrist (or null), and the lead times of its open
// schedules ("laufend").
export function getFoerderstellen(today = todayIso()) {
  return SOURCES.map((source, sIdx) => {
    const dates = source.fristen.flatMap(
      (f) => generateDeadlines(f.deadlines, today) || [],
    );
    const open = source.fristen.filter((f) => f.deadlines.type === "open");
    return {
      id: String(sIdx),
      ...sourceFields(source, sIdx),
      förderbereiche: unique(source.fristen.flatMap((f) => f.förderbereiche)),
      nextDeadline: dates.sort()[0] || null,
      hasFixed: source.fristen.some((f) => f.deadlines.type !== "open"),
      laufend: open.map((f) => f.eingabe).filter(Boolean),
    };
  });
}

// Eingabefristen: one row per Förderstelle and date, with the Förderbereiche
// that date is for (dates shared by several schedules merge). Open
// schedules give one row each with date null, their `eingabe` and
// `leadDays`. Fixed schedules whose dates have all passed give no row.
export function getEingabefristen(today = todayIso()) {
  const rows = [];
  SOURCES.forEach((source, sIdx) => {
    const byDate = new Map();
    source.fristen.forEach((frist, fIdx) => {
      const dates = generateDeadlines(frist.deadlines, today);
      if (dates === null) {
        rows.push({
          id: `${sIdx}-open-${fIdx}`,
          ...sourceFields(source, sIdx),
          source_url: frist.sourceUrl || source.sourceUrl,
          förderbereiche: frist.förderbereiche,
          date: null,
          eingabe: frist.eingabe || null,
          leadDays: frist.leadDays || 0,
        });
        return;
      }
      for (const date of dates) {
        const row = byDate.get(date) || {
          id: `${sIdx}-${date}`,
          ...sourceFields(source, sIdx),
          source_url: frist.sourceUrl || source.sourceUrl,
          förderbereiche: [],
          date,
          eingabe: null,
          leadDays: 0,
        };
        row.förderbereiche = unique([
          ...row.förderbereiche,
          ...frist.förderbereiche,
        ]);
        byDate.set(date, row);
      }
    });
    rows.push(...byDate.values());
  });
  return rows;
}

// Returns the oldest verifiedAt across all sources — i.e. worst-case staleness.
export function getOldestVerifiedAt() {
  if (SOURCES.length === 0) return null;
  return SOURCES.map((s) => s.verifiedAt)
    .filter(Boolean)
    .sort()[0];
}

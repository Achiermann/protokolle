// Single source of truth for Förderstellen + their programs.
// Re-verify each source annually (open the URL, check that the patterns/dates
// still match) and bump `verifiedAt`. The Eingabefristen UI surfaces the oldest
// verifiedAt as a "Stand"-badge so stale data is visible.
// A program may carry its own sourceUrl when it has a page of its own.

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

// Pro Helvetia Internationale Präsenz, Gesuche über CHF 50'000.
const PROHELVETIA_QUARTERLY = [
  { month: 3, day: 1 },
  { month: 6, day: 1 },
  { month: 9, day: 1 },
  { month: 12, day: 1 },
];

// Schwyz publishes a fresh deadline calendar each year — extend annually.
// 2027 as published on sz.ch (checked 2026-12-07; 1. Januar 2027 is what
// the Kanton lists, although it's a holiday).
const SCHWYZ_DEADLINES = [
  '2026-01-02',
  '2026-03-06',
  '2026-06-05',
  '2026-08-14',
  '2026-10-23',
  '2027-01-01',
  '2027-03-05',
  '2027-05-21',
  '2027-08-27',
  '2027-10-22',
];

// Stiftung Pro Innerrhoden (via Kulturamt Appenzell I.Rh.): the Stiftungsrat
// meets about four times a year (meist Februar, Juni, September, November);
// the Kulturamt publishes each year's Eingabetermine on ai.ch — extend
// annually. 2026 as published; 2027 not out yet (checked 2026-12-07).
const PRO_INNERRHODEN_DEADLINES = ['2026-02-20', '2026-05-08', '2026-08-14', '2026-10-30'];

// Get Going! is an annual call (early summer, results mid-December). Only officially
// published deadlines belong here — add the 2027 date once fondation-suisa.ch announces it.
const GET_GOING_DEADLINES = ['2026-07-15'];

const FOUR_CATEGORIES = [
  'Konzerttournee Inland',
  'Konzerttournee Ausland',
  'Tonträgerproduktion',
  'Promotion und Diffusion',
];

export const SOURCES = [
  {
    sourceUrl:
      'https://www.zh.ch/de/sport-kultur/kultur/kulturfoerderung/kulturschaffende-projekte/musik.html',
    förderstelle: 'Fachstelle Kultur Kanton Zürich',
    kanton: 'Zürich',
    stadt: null,
    verifiedAt: '2026-12-07',
    programs: [
      {
        förderformat: 'Projektbeiträge',
        förderbereiche: FOUR_CATEGORIES,
        deadlines: { type: 'annual', monthDays: ZH_FEB_MAY_SEP_NOV },
      },
      {
        // Förderperiode 2027–29 (Eingabe 31.05.2026); the next call is for
        // 2030–32 — add its date once zh.ch publishes it.
        förderformat: 'Mehrjährige Förderung Gruppen',
        förderbereiche: FOUR_CATEGORIES,
        deadlines: { type: 'fixed', dates: ['2026-05-31'] },
      },
    ],
  },
  {
    sourceUrl:
      'https://stadt.winterthur.ch/themen/leben-in-winterthur/kultur/kulturfoerderung/projektfoerderung',
    förderstelle: 'Kulturförderung Stadt Winterthur',
    kanton: 'Zürich',
    stadt: 'Winterthur',
    verifiedAt: '2026-12-07',
    programs: [
      {
        förderformat: 'Projekt-/Programmbeitrag (Konzerte in Winterthur)',
        förderbereiche: ['Konzerttournee Inland'],
        deadlines: { type: 'annual', monthDays: WINTERTHUR_JAN_MAY_SEP_15 },
      },
      {
        förderformat: 'Produktionsbeitrag',
        förderbereiche: ['Tonträgerproduktion', 'Promotion und Diffusion'],
        deadlines: { type: 'annual', monthDays: WINTERTHUR_JAN_MAY_SEP_15 },
      },
      {
        förderformat: 'Tourneebeitrag',
        förderbereiche: ['Konzerttournee Inland', 'Konzerttournee Ausland'],
        deadlines: { type: 'annual', monthDays: WINTERTHUR_JAN_MAY_SEP_15 },
      },
    ],
  },
  {
    sourceUrl:
      'https://www.stadt-zuerich.ch/de/stadtleben/kultur/kultur-foerdern/uebersicht-foerdermassnahmen/musikproduktionsbeitrag-jazz-rock-pop.html',
    förderstelle: 'Stadt Zürich Kulturförderung',
    kanton: 'Zürich',
    stadt: 'Zürich',
    verifiedAt: '2026-12-07',
    programs: [
      {
        förderformat: 'Musikproduktionsbeitrag Jazz/Rock/Pop',
        förderbereiche: ['Tonträgerproduktion', 'Promotion und Diffusion'],
        deadlines: { type: 'annual', monthDays: ZH_FEB_MAY_SEP_NOV },
      },
      {
        förderformat: 'Live-Beitrag Jazz/Rock/Pop',
        förderbereiche: ['Konzerttournee Inland', 'Konzerttournee Ausland'],
        deadlines: { type: 'annual', monthDays: ZH_FEB_MAY_SEP_NOV },
      },
    ],
  },
  {
    sourceUrl:
      'https://www.sz.ch/bildungsdepartement/amt-fuer-kultur/kulturfoerderung/beitraege-und-foerderung/beitragsgesuche.html/8756-8758-8802-9466-9471-9923-9992-9993',
    förderstelle: 'Kulturförderung Kanton Schwyz',
    kanton: 'Schwyz',
    stadt: null,
    verifiedAt: '2026-12-07',
    programs: [
      {
        förderformat: 'Beitragsgesuche',
        förderbereiche: [
          'Konzerttournee Inland',
          'Konzerttournee Ausland',
          'Tonträgerproduktion',
        ],
        deadlines: { type: 'fixed', dates: SCHWYZ_DEADLINES },
      },
    ],
  },
  {
    sourceUrl: 'https://ai.ch/verwaltung/kommissionen/stiftungsrat-stiftung-pro-innerrhoden',
    förderstelle: 'Kulturförderung Kanton Appenzell I.Rh. (Stiftung Pro Innerrhoden)',
    kanton: 'Appenzell Innerrhoden',
    stadt: null,
    verifiedAt: '2026-12-07',
    programs: [
      {
        // Richtlinien (07.03.2024): Musik is a Schwerpunkt; needs a Bezug zum
        // Kanton (Wohnsitz ≥ 1 Jahr, Werk/Lebensabschnitt im Kanton, or the
        // project takes place mainly in AI) and must widen the local
        // Kulturangebot — hence no Konzerttournee Ausland.
        förderformat: 'Beiträge an Kulturprojekte (Gesuch beim Kulturamt)',
        förderbereiche: ['Konzerttournee Inland', 'Tonträgerproduktion'],
        deadlines: { type: 'fixed', dates: PRO_INNERRHODEN_DEADLINES },
      },
    ],
  },
  {
    sourceUrl: 'https://engagement.migros.ch/de/foerderung-beantragen/kulturprozent-migros-zuerich',
    förderstelle: 'Migros Kulturprozent Zürich',
    kanton: 'Zürich',
    stadt: 'Zürich',
    verifiedAt: '2026-12-07',
    programs: [
      {
        förderformat: 'Kulturprozent (ganzjährig, 6 Wochen vor Veranstaltung)',
        förderbereiche: ['Konzerttournee Inland'],
        deadlines: { type: 'open' },
      },
    ],
  },
  {
    sourceUrl: 'https://prohelvetia.ch/de/foerderung-finden/kreation-und-produktion-aktuelle-musik/',
    förderstelle: 'Pro Helvetia',
    kanton: null,
    stadt: null,
    verifiedAt: '2026-12-07',
    programs: [
      {
        förderformat: 'Kreation und Produktion: aktuelle Musik',
        förderbereiche: ['Tonträgerproduktion', 'Promotion und Diffusion'],
        deadlines: { type: 'annual', monthDays: PROHELVETIA_MAR_SEP },
      },
      {
        // Tourneen und Auftritte im Ausland (no tours within Switzerland,
        // per the Musik FAQ). Up to CHF 50'000 open all year: 8 weeks
        // (≤ CHF 25'000) or 4 months before the tour starts.
        sourceUrl: 'https://prohelvetia.ch/de/foerderung-finden/internationale-prasenz/',
        förderformat:
          'Internationale Präsenz (ganzjährig, 8 Wochen bzw. 4 Monate vor Tourneestart)',
        förderbereiche: ['Konzerttournee Ausland'],
        deadlines: { type: 'open' },
      },
      {
        sourceUrl: 'https://prohelvetia.ch/de/foerderung-finden/internationale-prasenz/',
        förderformat: "Internationale Präsenz (Gesuche über CHF 50'000)",
        förderbereiche: ['Konzerttournee Ausland'],
        deadlines: { type: 'annual', monthDays: PROHELVETIA_QUARTERLY },
      },
    ],
  },
  {
    sourceUrl: 'https://fondation-suisa.ch/de/gesuche/',
    förderstelle: 'Fondation SUISA',
    kanton: null,
    stadt: null,
    verifiedAt: '2026-12-07',
    programs: [
      {
        // Förderreglement (13.12.2022) excludes Tonträger («studiotechnische Aufnahmen …
        // sowie deren Umsetzung und Vervielfältigung») — hence no Tonträgerproduktion.
        förderformat: 'Projektförderung Bekanntmachung und Verbreitung (laufend, 3 Monate vor Projektstart)',
        förderbereiche: ['Konzerttournee Inland', 'Konzerttournee Ausland', 'Promotion und Diffusion'],
        deadlines: { type: 'open' },
      },
      {
        förderformat: 'Get Going! Förderbeiträge (jährliche Ausschreibung)',
        förderbereiche: FOUR_CATEGORIES,
        deadlines: { type: 'fixed', dates: GET_GOING_DEADLINES },
      },
    ],
  },
  {
    sourceUrl: 'https://www.interpretenstiftung.ch/de/angebote/live-darbietungen-und-tourneen/',
    förderstelle: 'Schweizerische Interpretenstiftung SIS',
    kanton: null,
    stadt: null,
    verifiedAt: '2026-12-07',
    programs: [
      {
        // Max. CHF 5000 pro Gesuch; Audio-/Videoproduktionen sind ausgeschlossen.
        förderformat: 'Live-Darbietungen und Tourneen (laufend, 2 Monate vor erstem Auftritt)',
        förderbereiche: ['Konzerttournee Inland', 'Konzerttournee Ausland', 'Promotion und Diffusion'],
        deadlines: { type: 'open' },
      },
    ],
  },
];

function generateDeadlines(spec, today) {
  if (spec.type === 'open') return null;
  if (spec.type === 'annual') {
    const startYear = parseInt(today.slice(0, 4), 10);
    const result = [];
    for (let y = startYear; y <= startYear + 1; y++) {
      for (const { month, day } of spec.monthDays) {
        const iso = `${y}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
        if (iso >= today) result.push(iso);
      }
    }
    return result.sort();
  }
  if (spec.type === 'fixed') {
    return spec.dates.filter((d) => d >= today).sort();
  }
  throw new Error(`Unknown deadline type: ${spec.type}`);
}

function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

export function getFoerderungen(today = todayIso()) {
  return SOURCES.flatMap((source, sIdx) =>
    source.programs.map((p, pIdx) => ({
      id: `${sIdx}-${pIdx}`,
      förderstelle: source.förderstelle,
      kanton: source.kanton,
      stadt: source.stadt,
      förderformat: p.förderformat,
      förderbereiche: p.förderbereiche,
      eingabefristen: generateDeadlines(p.deadlines, today),
      source_url: p.sourceUrl || source.sourceUrl,
      verifiedAt: source.verifiedAt,
    }))
  );
}

// Returns the oldest verifiedAt across all sources — i.e. worst-case staleness.
export function getOldestVerifiedAt() {
  if (SOURCES.length === 0) return null;
  return SOURCES.map((s) => s.verifiedAt)
    .filter(Boolean)
    .sort()[0];
}

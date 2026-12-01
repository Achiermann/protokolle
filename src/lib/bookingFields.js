// Field catalogue of a booking gig, shared by the API (whitelists) and the UI.
// A new gig is created from this "footprint" (the Winterthur gig's shape):
// every field present, every value empty.

export const SHOW_TEXT_FIELDS = [
  "label",
  "event_name",
  "hosting",
  "deal",
  "ticket_price",
  "schedule",
  "set_length",
  "line_up",
  "dinner",
  "accommodation",
  "tech_person",
  "merch_person",
  "tech_notes",
  "notes",
  "payout",
  "parking",
  "accommodation_label",
  "accommodation_address",
];

export const VENUE_TEXT_FIELDS = [
  "name",
  "city",
  "address",
  "contact_name",
  "contact_email",
  "tech_specs",
  "notes",
  "country",
  "canton",
  "website",
  "contact_url",
  "status",
  "history",
  "played_by",
  "concert_series",
  "phone",
  "kind",
];

// Booking › Persona (booking_personas): editable text columns.
export const PERSONA_TEXT_FIELDS = [
  "name",
  "agency",
  "function",
  "country",
  "city",
  "website",
  "email",
  "phone",
  "notes",
  "contact_person",
  "relation",
  "industry",
  "job_title",
  "region",
  "district",
];

// booking_venues.kind: a club (Venue) or a festival — shown as separate
// lists under Venues / Festivals, combined everywhere else.
export const VENUE_KINDS = [
  { key: "venue", label: "Venues", singular: "Venue" },
  { key: "festival", label: "Festivals", singular: "Festival" },
];

// Swiss cantons (official abbreviations), for venues with country CH.
export const SWISS_CANTONS = [
  "AG",
  "AI",
  "AR",
  "BE",
  "BL",
  "BS",
  "FR",
  "GE",
  "GL",
  "GR",
  "JU",
  "LU",
  "NE",
  "NW",
  "OW",
  "SG",
  "SH",
  "SO",
  "SZ",
  "TG",
  "TI",
  "UR",
  "VD",
  "VS",
  "ZG",
  "ZH",
];

// Countries a venue can be in (ISO 3166-1 alpha-2), in tab order.
export const VENUE_COUNTRIES = [
  { code: "CH", name: "Schweiz" },
  { code: "DE", name: "Deutschland" },
  { code: "GB", name: "Grossbritannien" },
  { code: "AT", name: "Österreich" },
  { code: "BE", name: "Belgien" },
  { code: "CZ", name: "Tschechien" },
  { code: "ES", name: "Spanien" },
  { code: "FR", name: "Frankreich" },
  { code: "IT", name: "Italien" },
  { code: "LU", name: "Luxemburg" },
  { code: "NL", name: "Niederlande" },
];
export const DEFAULT_VENUE_COUNTRY = "CH";

// Country codes on offer: the fixed list first, then any other code a venue
// happens to carry (Venues tabs, project Territorium).
export const venueCountryCodes = (venues) => {
  const codes = VENUE_COUNTRIES.map((c) => c.code);
  for (const v of venues) {
    if (v.country && !codes.includes(v.country)) codes.push(v.country);
  }
  return codes;
};

export const countryName = (code) =>
  VENUE_COUNTRIES.find((c) => c.code === code)?.name || code;

// First-level region of a venue, per country: what the canton is for CH.
// Stored in the `canton` column for every country (CH keeps its two-letter
// abbreviations, all others use the German name).
export const VENUE_REGIONS = {
  CH: { label: "Kanton", values: SWISS_CANTONS },
  DE: {
    label: "Bundesland",
    values: [
      "Baden-Württemberg",
      "Bayern",
      "Berlin",
      "Brandenburg",
      "Bremen",
      "Hamburg",
      "Hessen",
      "Mecklenburg-Vorpommern",
      "Niedersachsen",
      "Nordrhein-Westfalen",
      "Rheinland-Pfalz",
      "Saarland",
      "Sachsen",
      "Sachsen-Anhalt",
      "Schleswig-Holstein",
      "Thüringen",
    ],
  },
  GB: {
    label: "Landesteil",
    values: ["England", "Schottland", "Wales", "Nordirland"],
  },
  AT: {
    label: "Bundesland",
    values: [
      "Burgenland",
      "Kärnten",
      "Niederösterreich",
      "Oberösterreich",
      "Salzburg",
      "Steiermark",
      "Tirol",
      "Vorarlberg",
      "Wien",
    ],
  },
  BE: {
    label: "Region",
    values: ["Brüssel-Hauptstadt", "Flandern", "Wallonien"],
  },
  CZ: {
    label: "Region",
    values: [
      "Prag",
      "Mittelböhmen",
      "Südböhmen",
      "Pilsen",
      "Karlsbad",
      "Aussig",
      "Reichenberg",
      "Königgrätz",
      "Pardubitz",
      "Vysočina",
      "Südmähren",
      "Olmütz",
      "Zlín",
      "Mährisch-Schlesien",
    ],
  },
  ES: {
    label: "Autonome Gemeinschaft",
    values: [
      "Andalusien",
      "Aragonien",
      "Asturien",
      "Balearen",
      "Baskenland",
      "Extremadura",
      "Galicien",
      "Kanarische Inseln",
      "Kantabrien",
      "Kastilien-La Mancha",
      "Kastilien und León",
      "Katalonien",
      "La Rioja",
      "Madrid",
      "Murcia",
      "Navarra",
      "Valencia",
      "Ceuta",
      "Melilla",
    ],
  },
  FR: {
    label: "Region",
    values: [
      "Auvergne-Rhône-Alpes",
      "Bourgogne-Franche-Comté",
      "Bretagne",
      "Centre-Val de Loire",
      "Grand Est",
      "Hauts-de-France",
      "Île-de-France",
      "Korsika",
      "Normandie",
      "Nouvelle-Aquitaine",
      "Okzitanien",
      "Pays de la Loire",
      "Provence-Alpes-Côte d'Azur",
    ],
  },
  IT: {
    label: "Region",
    values: [
      "Abruzzen",
      "Aostatal",
      "Apulien",
      "Basilikata",
      "Emilia-Romagna",
      "Friaul-Julisch Venetien",
      "Kalabrien",
      "Kampanien",
      "Latium",
      "Ligurien",
      "Lombardei",
      "Marken",
      "Molise",
      "Piemont",
      "Sardinien",
      "Sizilien",
      "Toskana",
      "Trentino-Südtirol",
      "Umbrien",
      "Venetien",
    ],
  },
  LU: {
    label: "Kanton",
    values: [
      "Capellen",
      "Clerf",
      "Diekirch",
      "Echternach",
      "Esch an der Alzette",
      "Grevenmacher",
      "Luxemburg",
      "Mersch",
      "Redingen",
      "Remich",
      "Vianden",
      "Wiltz",
    ],
  },
  NL: {
    label: "Provinz",
    values: [
      "Drenthe",
      "Flevoland",
      "Friesland",
      "Gelderland",
      "Groningen",
      "Limburg",
      "Nordbrabant",
      "Nordholland",
      "Overijssel",
      "Südholland",
      "Utrecht",
      "Zeeland",
    ],
  },
};

// Column / field label for a country's region ("Kanton", "Bundesland", …).
export const regionLabel = (country) =>
  VENUE_REGIONS[country]?.label || "Region";

// Internal checklists (Intern only, never in Public or the PDF).
export const CHECKLISTS = [
  {
    title: "Checkliste Tech",
    items: [
      { key: "rider", label: "Rider" },
      { key: "parkplatz", label: "Parkplatz" },
    ],
  },
  {
    title: "Checkliste Promo",
    items: [
      { key: "bild", label: "Bild" },
      { key: "bio", label: "Bio" },
      { key: "social_links", label: "Social Links" },
      { key: "hoerprobe", label: "Hörprobe" },
      { key: "website", label: "Website" },
      { key: "video", label: "Video" },
    ],
  },
];

export const CHECKLIST_KEYS = CHECKLISTS.flatMap((list) =>
  list.items.map((item) => item.key),
);

// Placeholder name of the venue a new gig starts with.
export const NEW_VENUE_NAME = "Neue Venue";

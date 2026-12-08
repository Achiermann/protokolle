import { KIND_FOERDERBEREICH } from "@/lib/projectKinds";

// Territorien Schweiz (Einstellungen › Workspace): the cantons a workspace
// can pick, in this order everywhere. Stored in finance_settings.territories
// (migration 0060); the names match `kanton` in data/foerderstellen.
export const TERRITORIES = [
  "Zürich",
  "Schwyz",
  "Appenzell Innerrhoden",
  "Appenzell Ausserrhoden",
  "Aargau",
  "Basel",
  "Luzern",
];

// Short labels for the Einstellungen buttons, so all fit on one line.
export const TERRITORY_LABELS = {
  "Appenzell Innerrhoden": "Appenzell I.Rh.",
  "Appenzell Ausserrhoden": "Appenzell A.Rh.",
};

// Förderstellen without a canton (Pro Helvetia, SUISA, …) apply everywhere.
export const UEBERGREIFEND = "Übergreifend";

// The programs a workspace sees: those of its cantons plus the nationwide
// ones. No canton picked = all of them (nothing hidden by default).
export function filterByTerritories(items, territories) {
  if (!territories?.length) return items;
  const picked = new Set(territories);
  return items.filter((item) => item.kanton == null || picked.has(item.kanton));
}

// Eingabefristen › "Eignet sich für": the workspace's projects an
// Eingabefrist (a row of getEingabefristen) fits. A project fits when its
// Art maps to one of the row's Förderbereiche (lib/projectKinds), it hasn't
// ended, and — since a Gesuch goes in before the project — it starts after
// the deadline; for open rows ("laufend") at least the row's lead time
// (leadDays) after today. Projects without dates fit any deadline.
//   projects: [{ id, name, kind, start_date, end_date }]
export function fittingProjects(row, projects, today) {
  const bereiche = new Set(row.förderbereiche || []);
  const cutoff = row.date || addDays(today, row.leadDays || 0);
  return projects.filter((project) => {
    const bereich = KIND_FOERDERBEREICH[project.kind];
    if (!bereich || !bereiche.has(bereich)) return false;
    if (project.end_date && project.end_date < today) return false;
    if (project.start_date && project.start_date <= cutoff) return false;
    return true;
  });
}

function addDays(iso, days) {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

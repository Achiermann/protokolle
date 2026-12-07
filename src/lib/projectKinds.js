// Art of a project, offered wherever a project is made (Protokolle ›
// Timeline, Finanzen › Projektbuchhaltung). Tour / Konzertphase / Show are
// booking projects (booking_projects, also shown in the Booking app); the
// others stay plain timeline projects (projects.kind, migration 0057). Both
// show up in Finanzen by themselves (migration 0053).
export const PROJECT_KINDS = [
  { value: "sonstige", label: "Sonstige" },
  { value: "tour", label: "Tour" },
  { value: "konzertphase", label: "Konzertphase" },
  { value: "show", label: "Show" },
  { value: "tontraeger", label: "Tonträgerproduktion" },
  { value: "promotion", label: "Promotion" },
];

export const BOOKING_KINDS = ["tour", "konzertphase", "show"];
export const TIMELINE_KINDS = ["sonstige", "tontraeger", "promotion"];

export const projectKindLabel = (kind) =>
  PROJECT_KINDS.find((k) => k.value === kind)?.label || "Sonstige";

// Creates the project where its Art belongs → { source, item }.
// addProject: useProjectsStore's; createBookingProject: useBookingStore's
// createProject.
export async function createProjectOfKind(
  { name, kind, start_date, end_date, exclude_from_ledger = false },
  { addProject, createBookingProject },
) {
  if (BOOKING_KINDS.includes(kind)) {
    const item = await createBookingProject(name, {
      kind,
      start_date,
      end_date,
      exclude_from_ledger,
    });
    return { source: "booking", item };
  }
  const item = await addProject({
    name,
    kind: TIMELINE_KINDS.includes(kind) ? kind : "sonstige",
    start_date,
    end_date,
    exclude_from_ledger,
  });
  return { source: "timeline", item };
}

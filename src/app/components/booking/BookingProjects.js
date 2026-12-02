"use client";

import {
  Fragment,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import toast from "react-hot-toast";
import {
  Check,
  ChevronDown,
  ChevronRight,
  FileDown,
  Mail,
  Phone,
  Plus,
  Send,
  Trash,
  X,
} from "lucide-react";
import { NEW_VENUE_NAME } from "@/lib/bookingFields";
import { peekJump, takeJump } from "@/lib/jump";
import { useBookingStore } from "../../stores/useBookingStore";
import { useAuthStore } from "../../stores/useAuthStore";
import ShowDetail from "./Tourplan";
import InternSheet from "./InternSheet";
import ShowCard from "./ShowCard";
import ProjectPanel from "./ProjectPanel";
import EditableField from "./EditableField";
import NoteClip from "./NoteClip";
import MailoutPanel from "./MailoutPanel";
import { useMailoutStore } from "../../stores/useMailoutStore";
import DatePicker from "../DatePicker";
import ConfirmDialog from "../ConfirmDialog";
import {
  formatDate,
  isUnusedPlaceholder,
  showTabLabel,
  showTitle,
} from "./bookingFormat";
import "../../../styles/entry-list.css";
import "../../../styles/booking/booking.css";

// Karteikarten of a project. `kinds` limits a tab to those project kinds;
// without it the tab is offered for every project. `adminOnly` tabs are
// hidden from non-admin members (they get Shows + Tourplan only).
const TABS = [
  { key: "booking", label: "Booking", adminOnly: true },
  { key: "shows", label: "Shows" },
  {
    key: "tourplan",
    label: "Tourplan",
    kinds: ["tour", "konzertphase", "show"],
  },
];

// Second row under the Booking tab. Auswahl comes first and is the default.
const BOOKING_VIEWS = [
  { key: "selection", label: "Auswahl" },
  { key: "all", label: "Alle Clubs / Festivals" },
];

// Where the user last was (project, tab, gig, Booking sub-view), so coming
// back to Projekte reopens that spot instead of the Tourplan. Per browser;
// stale ids fall back to the usual defaults below.
const NAV_STORAGE_KEY = "booking-projects-nav";

// Projekte and Vergangen remember their spot separately.
const navKey = (scope) =>
  scope === "past" ? `${NAV_STORAGE_KEY}-past` : NAV_STORAGE_KEY;

const readNav = (scope) => {
  try {
    return JSON.parse(localStorage.getItem(navKey(scope))) || {};
  } catch {
    return {};
  }
};

// Booking › Auswahl: Status of a venue within the project. `since` is the
// word before the date the status was set ("am 30.11.26"); none = no date.
const VENUE_STATUSES = [
  { key: "nicht_angeschrieben", label: "Nicht angeschrieben" },
  { key: "angeschrieben", label: "Angeschrieben", since: "am" },
  { key: "nachgehakt", label: "Nachgehakt", since: "am" },
  { key: "im_kontakt", label: "Im Kontakt", since: "seit" },
  // Zusage: "für" + the date of the gig (its show), entered when choosing it.
  { key: "zusage", label: "Zusage", since: "für" },
  { key: "absage", label: "Absage", since: "am" },
];

// Status badge colours: the Themen palette (entry-list-item-topic-c*), from
// open (red) through contact (gold → blue) to Zusage (green); Absage grey.
const STATUS_PILL = {
  nicht_angeschrieben: "entry-list-item-topic-c9",
  angeschrieben: "entry-list-item-topic-c7",
  nachgehakt: "entry-list-item-topic-c8",
  im_kontakt: "entry-list-item-topic-c3",
  zusage: "entry-list-item-topic-c5",
  absage: "booking-status-pill-neutral",
};

// 2026-11-30 → 30.11.26
const formatShortDate = (iso) => {
  const [y, m, d] = iso.split("-");
  return `${d}.${m}.${y.slice(2)}`;
};

// Timestamp → its calendar day in Switzerland (2026-12-03).
const swissIsoDate = (timestamp) =>
  new Date(timestamp).toLocaleDateString("sv-SE", {
    timeZone: "Europe/Zurich",
  });

const todayIso = () => {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

// mode "public": the read-only sheet (non-admin members).
// mode "intern": the same sheet with every value click-to-edit plus the
// admin-only fields — what admins always get (set in ClientWrapper).
// scope "current": projects whose Zeitraum hasn't ended (or has no end).
// scope "past": projects whose end date lies in the past (Sidebar ›
// Projekte › Vergangen).
export default function BookingProjects({
  mode = "public",
  scope = "current",
  // Sidebar › Mailvorlagen / Einstellungen (Mail-Konto) — from Neues Mailout.
  onOpenMailout,
  onOpenSettings,
}) {
  // *** VARIABLES ***
  const allProjects = useBookingStore((state) => state.projects);
  const isPastScope = scope === "past";
  const projects = useMemo(() => {
    const today = todayIso();
    return allProjects.filter(
      (p) => Boolean(p.end_date && p.end_date < today) === isPastScope,
    );
  }, [allProjects, isPastScope]);
  const shows = useBookingStore((state) => state.shows);
  const venues = useBookingStore((state) => state.venues);
  const loading = useBookingStore((state) => state.loading);
  const loaded = useBookingStore((state) => state.loaded);
  const ensureBooking = useBookingStore((state) => state.ensureBooking);
  const createProject = useBookingStore((state) => state.createProject);
  const createShow = useBookingStore((state) => state.createShow);
  const deleteShow = useBookingStore((state) => state.deleteShow);
  const deleteVenue = useBookingStore((state) => state.deleteVenue);
  const updateShow = useBookingStore((state) => state.updateShow);
  const setProjectSelectedVenues = useBookingStore(
    (state) => state.setProjectSelectedVenues,
  );
  const projectVenues = useBookingStore((state) => state.projectVenues);
  const updateProjectVenue = useBookingStore(
    (state) => state.updateProjectVenue,
  );
  const isIntern = mode === "intern";
  const workspaceName = useAuthStore((state) => state.workspace?.name) || "";

  // Dashboard › Neue Mitteilungen › a Booking reply: open its project in
  // Booking › Auswahl with the venue's info box unfolded (see lib/jump).
  // Projekte and Vergangen each take only jumps to their own projects.
  const [jump] = useState(() => {
    const target = peekJump("booking");
    if (!target || Boolean(target.past) !== isPastScope) return null;
    return takeJump("booking");
  });
  const [savedNav] = useState(() =>
    jump
      ? {
          projectId: jump.projectId,
          tab: "booking",
          showId: null,
          bookingView: "selection",
        }
      : readNav(scope),
  );
  const [selectedProjectId, setSelectedProjectId] = useState(
    savedNav.projectId ?? null,
  );
  const [activeTab, setActiveTab] = useState(
    "tab" in savedNav ? savedNav.tab : "tourplan",
  );
  const [selectedShowId, setSelectedShowId] = useState(savedNav.showId ?? null);
  const [bookingView, setBookingView] = useState(
    BOOKING_VIEWS.some((v) => v.key === savedNav.bookingView)
      ? savedNav.bookingView
      : "selection",
  );
  // Where each project was left: { [projectId]: { tab, bookingView, showId } }.
  // Switching to a project returns there; the overview (tab null) is never
  // stored, it only opens by clicking the already active project.
  const [projectNav, setProjectNav] = useState(() =>
    savedNav.perProject && typeof savedNav.perProject === "object"
      ? savedNav.perProject
      : {},
  );
  const [pdfBusy, setPdfBusy] = useState(false);
  const [creating, setCreating] = useState(false);
  // Booking › Auswahl › Neues Mailout: { projectId, venueIds } while open —
  // the venues ticked in the table's Mailout column.
  const [mailout, setMailout] = useState(null);

  const project =
    projects.find((p) => p.id === selectedProjectId) || projects[0] || null;
  const tabs = project
    ? TABS.filter(
        (t) =>
          (!t.kinds || t.kinds.includes(project.kind)) &&
          (!t.adminOnly || isIntern),
      )
    : [];
  // activeTab null = no tab chosen: the project overview (Intern only),
  // reached by clicking a project pill.
  const tab =
    activeTab === null && isIntern
      ? null
      : tabs.find((t) => t.key === activeTab) || tabs[0] || null;

  const venueById = useMemo(
    () => new Map(venues.map((v) => [v.id, v])),
    [venues],
  );

  // Booking › Alle Clubs: venues in the project's Territorium, by name.
  // Untouched "+ Neuer Gig" placeholder venues are left out.
  const territories = project?.territories ?? [];
  const territoryKey = territories.join(",");
  const territoryVenues = useMemo(() => {
    const codes = territoryKey ? territoryKey.split(",") : [];
    // Only relevant venues (Venues › Relevant ✓) inside the Territorium.
    return venues
      .filter(
        (v) =>
          codes.includes(v.country) &&
          v.relevant !== false &&
          v.name !== NEW_VENUE_NAME,
      )
      .sort((a, b) => a.name.localeCompare(b.name, "de-CH"));
  }, [venues, territoryKey]);

  // Booking › Auswahl: the venues switched on in Alle Clubs — same list,
  // same layout, only the selected ones (still limited to the Territorium).
  const selectedVenueIds = useMemo(
    () => new Set(project?.selected_venues ?? []),
    [project?.selected_venues],
  );
  const listedVenues =
    bookingView === "selection"
      ? territoryVenues.filter((v) => selectedVenueIds.has(v.id))
      : territoryVenues;
  // Switches only in Alle Clubs (admins); Auswahl is a plain list.
  const showVenueSwitch = isIntern && bookingView === "all";
  // Auswahl adds Kommentar · Status · Feedback (per project × venue).
  const isSelectionView = bookingView === "selection";
  const venueMail = useMailoutStore((state) => state.venueMail);
  const syncProject = useMailoutStore((state) => state.syncProject);
  const mailByVenue = useMemo(
    () =>
      new Map(
        venueMail
          .filter((r) => r.project_id === project?.id)
          .map((r) => [r.venue_id, r]),
      ),
    [venueMail, project?.id],
  );
  // Neues Mailout open for this project: the table gets its Mailout column.
  const mailoutActive =
    isIntern && isSelectionView && mailout?.projectId === project?.id;
  const venueStateById = useMemo(
    () =>
      new Map(
        projectVenues
          .filter((r) => r.project_id === project?.id)
          .map((r) => [r.venue_id, r]),
      ),
    [projectVenues, project?.id],
  );
  const projectShows = useMemo(
    () =>
      project
        ? shows
            .filter((s) => s.project_id === project.id)
            .sort((a, b) => a.show_date.localeCompare(b.show_date))
        : [],
    [shows, project],
  );

  // Default to the next upcoming show (or the last one once the tour is over).
  const selectedShow = useMemo(() => {
    const chosen = projectShows.find((s) => s.id === selectedShowId);
    if (chosen) return chosen;
    const today = todayIso();
    return (
      projectShows.find((s) => s.show_date >= today) ||
      projectShows[projectShows.length - 1] ||
      null
    );
  }, [projectShows, selectedShowId]);

  // *** FUNCTIONS/HANDLERS ***
  useEffect(() => {
    ensureBooking();
  }, [ensureBooking]);

  // Booking › Auswahl: read the mailbox back once per page load — sent
  // Mailout mails → Angeschrieben / Nachgehakt, replies → Im Kontakt.
  const syncProjectId =
    isIntern && tab?.key === "booking" && isSelectionView ? project?.id : null;
  useEffect(() => {
    if (!syncProjectId) return;
    syncProject(syncProjectId).catch((error) => toast.error(error.message));
  }, [syncProjectId, syncProject]);

  useEffect(() => {
    try {
      localStorage.setItem(
        navKey(scope),
        JSON.stringify({
          projectId: selectedProjectId,
          tab: activeTab,
          showId: selectedShowId,
          bookingView,
          perProject: projectNav,
        }),
      );
    } catch {
      // storage blocked (private mode): just don't remember
    }
  }, [
    scope,
    selectedProjectId,
    activeTab,
    selectedShowId,
    bookingView,
    projectNav,
  ]);

  // Remember where the current project is (not while its overview is open).
  const currentProjectId = project?.id;
  useEffect(() => {
    if (!currentProjectId || activeTab === null) return;
    setProjectNav((prev) => {
      const saved = prev[currentProjectId];
      if (
        saved?.tab === activeTab &&
        saved?.bookingView === bookingView &&
        saved?.showId === selectedShowId
      )
        return prev;
      return {
        ...prev,
        [currentProjectId]: {
          tab: activeTab,
          bookingView,
          showId: selectedShowId,
        },
      };
    });
  }, [currentProjectId, activeTab, bookingView, selectedShowId]);

  // Switch in the first column: adds/removes a venue from the Auswahl.
  const handleToggleVenue = async (venueId) => {
    if (!project) return;
    const current = project.selected_venues ?? [];
    const next = current.includes(venueId)
      ? current.filter((id) => id !== venueId)
      : [...current, venueId];
    try {
      await setProjectSelectedVenues(project.id, next);
    } catch (error) {
      toast.error(error.message);
    }
  };

  // Every Auswahl row has an arrow that unfolds an info box with the
  // Kommentar (no column of its own) and the Feedback in full. The overflow
  // report of the clipped Feedback cell is kept for NoteClip.
  const [noteOverflow, setNoteOverflow] = useState({});
  const [expandedVenues, setExpandedVenues] = useState(
    () => new Set(jump ? [jump.venueId] : []),
  );
  // Scroll the jumped-to venue into view once its row is rendered.
  const jumpScrolled = useRef(false);
  useEffect(() => {
    if (!jump || jumpScrolled.current) return;
    const row = document.getElementById(`booking-venue-row-${jump.venueId}`);
    if (!row) return;
    jumpScrolled.current = true;
    row.scrollIntoView({ behavior: "smooth", block: "center" });
  });
  // Projekte › Shows: the show whose info card is unfolded (one at a time).
  const [openShowId, setOpenShowId] = useState(null);
  const reportOverflow = useCallback((venueId, field, cut) => {
    setNoteOverflow((prev) =>
      Boolean(prev[venueId]?.[field]) === cut
        ? prev
        : { ...prev, [venueId]: { ...prev[venueId], [field]: cut } },
    );
  }, []);
  const toggleExpanded = (venueId) => {
    // Opening the box shows the Letzte Antwort: it counts as read.
    if (isIntern && !expandedVenues.has(venueId) && project?.id)
      useMailoutStore.getState().markReplySeen(project.id, venueId);
    setExpandedVenues((prev) => {
      const next = new Set(prev);
      if (next.has(venueId)) next.delete(venueId);
      else next.add(venueId);
      return next;
    });
  };

  // Neues Mailout: every listed venue with an address starts ticked.
  const startMailout = () =>
    setMailout({
      projectId: project.id,
      venueIds: new Set(
        listedVenues.filter((v) => v.contact_email?.trim()).map((v) => v.id),
      ),
    });

  const toggleMailoutVenue = (venueId) =>
    setMailout((prev) => {
      const venueIds = new Set(prev.venueIds);
      if (venueIds.has(venueId)) venueIds.delete(venueId);
      else venueIds.add(venueId);
      return { ...prev, venueIds };
    });

  const saveVenueState = async (venueId, updates) => {
    if (!project) return;
    try {
      await updateProjectVenue(project.id, venueId, updates);
    } catch (error) {
      toast.error(error.message);
    }
  };

  // The project's show at a venue (the gig a Zusage stands for), if any.
  const showAtVenue = (venueId) =>
    projectShows.find((s) => s.venue_id === venueId) || null;

  // Venue whose Zusage date is being entered: { venueId, date }.
  const [zusageDraft, setZusageDraft] = useState(null);
  const [zusageBusy, setZusageBusy] = useState(false);
  // The "für <Datum>" the Zusage calendar opens under.
  const zusageAnchorRef = useRef(null);
  const closeZusage = useCallback(() => setZusageDraft(null), []);

  // Every status except "Nicht angeschrieben" / "Zusage" stamps today's date;
  // back to "Nicht angeschrieben" clears it. "Zusage" first asks for the date
  // the gig takes place (saved on confirming the date, see confirmZusage).
  const handleStatusChange = async (venueId, status) => {
    if (status === "zusage") {
      const show = showAtVenue(venueId);
      setZusageDraft({
        venueId,
        date: show?.show_date || project?.start_date || todayIso(),
      });
      return;
    }
    if (zusageDraft?.venueId === venueId) setZusageDraft(null);
    await saveVenueState(venueId, {
      status,
      contacted_on: status === "nicht_angeschrieben" ? null : todayIso(),
    });
  };

  // "Zusage für <Datum>": saves the status with that date and puts the gig
  // into the project — a new show at the venue (Shows + Tourplan), or the
  // existing one moved to that date.
  const confirmZusage = async (date) => {
    if (!project || !zusageDraft || !date || zusageBusy) return;
    const { venueId } = zusageDraft;
    setZusageBusy(true);
    try {
      await updateProjectVenue(project.id, venueId, {
        status: "zusage",
        contacted_on: date,
      });
      const show = showAtVenue(venueId);
      if (!show) {
        await createShow(project.id, date, venueId);
        toast.success(`Show am ${formatShortDate(date)} eingetragen`);
      } else if (show.show_date !== date) {
        await updateShow(show.id, { show_date: date });
        toast.success(`Show auf den ${formatShortDate(date)} verschoben`);
      }
      setZusageDraft(null);
    } catch (error) {
      toast.error(error.message);
    } finally {
      setZusageBusy(false);
    }
  };

  const handleProjectChange = (id) => {
    setSelectedProjectId(id);
    setSelectedShowId(null);
  };

  // Project pills:
  //  - another project → back to where it was left (tab, Booking view, show);
  //    a project never opened keeps the current tab.
  //  - the active project again → its overview (name, Territorium, Zugriff).
  //    Members without admin rights have no overview.
  const handleProjectClick = (id) => {
    if (id === project?.id) {
      if (isIntern) setActiveTab(null);
      return;
    }
    const saved = projectNav[id];
    setSelectedProjectId(id);
    setSelectedShowId(saved?.showId ?? null);
    if (saved) {
      setActiveTab(saved.tab);
      if (saved.bookingView) setBookingView(saved.bookingView);
    } else if (activeTab === null) {
      // Leaving an overview for a fresh project: use the last real tab.
      setActiveTab(projectNav[project?.id]?.tab ?? "tourplan");
    }
  };

  // Straight to a project's overview (a new project, to rename it).
  const openProjectOverview = (id) => {
    handleProjectChange(id);
    if (isIntern) setActiveTab(null);
  };

  // "Neues Projekt", "Neues Projekt 2", … — renamed afterwards in the panel.
  const handleNewProject = async () => {
    const names = new Set(allProjects.map((p) => p.name));
    let name = "Neues Projekt";
    for (let n = 2; names.has(name); n += 1) name = `Neues Projekt ${n}`;
    setCreating(true);
    try {
      const item = await createProject(name);
      openProjectOverview(item.id); // straight to its overview, to rename it
    } catch (error) {
      toast.error(error.message);
    } finally {
      setCreating(false);
    }
  };

  // New gig in the current project, dated the day after its last gig (or
  // today for an empty project), then selected for editing.
  const handleNewGig = async () => {
    if (!project) return;
    const last = projectShows[projectShows.length - 1]?.show_date;
    let date = todayIso();
    if (last) {
      const d = new Date(`${last}T12:00:00`);
      d.setDate(d.getDate() + 1);
      date = d.toISOString().slice(0, 10);
    }
    setCreating(true);
    try {
      const item = await createShow(project.id, date);
      setSelectedShowId(item.id);
      // Projekte › Shows: unfold the new show's card right away.
      setOpenShowId(item.id);
    } catch (error) {
      toast.error(error.message);
    } finally {
      setCreating(false);
    }
  };

  // Projekte › Shows: delete a show (and its untouched placeholder venue).
  // The trash button only asks (ConfirmDialog); the dialog's Löschen runs
  // confirmDeleteShow. { show, venue } while the dialog is open.
  const [pendingDelete, setPendingDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const cancelDeleteShow = useCallback(() => setPendingDelete(null), []);

  const confirmDeleteShow = async () => {
    const { show, venue } = pendingDelete;
    setDeleting(true);
    try {
      await deleteShow(show.id);
      if (isUnusedPlaceholder(venue, shows, show.id)) {
        await deleteVenue(venue.id);
      }
      if (openShowId === show.id) setOpenShowId(null);
      if (selectedShowId === show.id) setSelectedShowId(null);
      setPendingDelete(null);
    } catch (error) {
      toast.error(error.message);
    } finally {
      setDeleting(false);
    }
  };

  // The PDF code is only loaded on demand — it is heavy and browser-only.
  const handlePdf = async (pdfShows, withCover) => {
    if (!project || pdfShows.length === 0) return;
    setPdfBusy(true);
    try {
      const { downloadTourPdf } = await import("./TourPdf");
      await downloadTourPdf({
        workspaceName,
        project,
        shows: pdfShows,
        venueById,
        withCover,
      });
    } catch (error) {
      console.error(error);
      toast.error("PDF konnte nicht erstellt werden.");
    } finally {
      setPdfBusy(false);
    }
  };

  return (
    <div className="entry-list booking">
      <div className="entry-list-toolbar booking-toolbar">
        <div className="entry-list-header">
          <h2 className="section-title">
            {isPastScope ? "Vergangene Projekte" : "Projekte"}
          </h2>
        </div>

        {(projects.length > 0 || (isIntern && !isPastScope)) && (
          <div className="booking-project-picker" role="tablist">
            {projects.map((p) => (
              <button
                key={p.id}
                type="button"
                role="tab"
                aria-selected={project?.id === p.id}
                className={`booking-project-pill ${project?.id === p.id ? "active" : ""}`}
                onClick={() => handleProjectClick(p.id)}
              >
                {p.name}
              </button>
            ))}
            {isIntern && !isPastScope && (
              <button
                type="button"
                className="booking-project-pill booking-add-button"
                onClick={handleNewProject}
                disabled={creating}
              >
                <Plus size={14} />
                Neues Projekt
              </button>
            )}
          </div>
        )}

        {tabs.length > 0 && (
          <div className="booking-tabs" role="tablist">
            {tabs.map((t) => (
              <button
                key={t.key}
                type="button"
                role="tab"
                aria-selected={tab?.key === t.key}
                className={`booking-tab booking-tab-even ${tab?.key === t.key ? "active" : ""}`}
                onClick={() => setActiveTab(t.key)}
              >
                {t.label}
              </button>
            ))}
            {tab?.key === "tourplan" && projectShows.length > 0 && (
              <button
                type="button"
                className="secondary booking-pdf-button booking-tabs-action"
                onClick={() => handlePdf(projectShows, true)}
                disabled={pdfBusy}
              >
                <FileDown size={16} />
                {pdfBusy ? "PDF wird erstellt…" : "PDF Tour"}
              </button>
            )}
          </div>
        )}

        {tab?.key === "tourplan" && (projectShows.length > 0 || isIntern) && (
          <div
            className="booking-tabs booking-show-tabs"
            role="tablist"
            aria-label="Konzerte"
          >
            {isIntern && (
              <button
                type="button"
                className="booking-tab booking-add-button"
                onClick={handleNewGig}
                disabled={creating}
              >
                <Plus size={14} />
                Neuer Gig
              </button>
            )}
            {projectShows.map((show) => (
              <button
                key={show.id}
                type="button"
                role="tab"
                aria-selected={selectedShow?.id === show.id}
                className={`booking-tab booking-tab-even ${selectedShow?.id === show.id ? "active" : ""}`}
                onClick={() => setSelectedShowId(show.id)}
              >
                {showTabLabel(show, venueById.get(show.venue_id))}
              </button>
            ))}
          </div>
        )}
        {tab?.key === "booking" && (
          <div
            className="booking-tabs booking-show-tabs"
            role="tablist"
            aria-label="Booking"
          >
            {BOOKING_VIEWS.map((v) => (
              <button
                key={v.key}
                type="button"
                role="tab"
                aria-selected={bookingView === v.key}
                className={`booking-tab booking-tab-even ${bookingView === v.key ? "active" : ""}`}
                onClick={() => setBookingView(v.key)}
              >
                {v.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {loading && !loaded && <p>Projekte werden geladen...</p>}

      {/* Alle Clubs: every venue in the project's Territorium.
          Auswahl: the same table, only the venues switched on. */}
      {project &&
        tab?.key === "booking" &&
        (territories.length === 0 ? (
          <div className="entry-list-empty">
            <p>
              {isIntern
                ? "Noch kein Territorium gewählt — unten im Projekt die Länder anwählen."
                : "Für dieses Projekt ist noch kein Territorium festgelegt."}
            </p>
          </div>
        ) : territoryVenues.length === 0 ? (
          <div className="entry-list-empty">
            <p>
              Keine relevanten Venues / Festivals in {territories.join(", ")}.
            </p>
          </div>
        ) : listedVenues.length === 0 ? (
          <div className="entry-list-empty">
            <p>
              {isIntern
                ? "Noch nichts ausgewählt — unter Alle Clubs / Festivals per Schalter anwählen."
                : "Noch nichts ausgewählt."}
            </p>
          </div>
        ) : (
          <>
            <div className="booking-venues-scroll">
              <table
                className={`entry-list-table booking-venues-table ${bookingView === "selection" ? "booking-venues-selection" : ""}`}
              >
                <thead>
                  <tr>
                    {mailoutActive && (
                      <th className="booking-venue-select">Mailout</th>
                    )}
                    {showVenueSwitch && (
                      <th className="booking-venue-select">Auswahl</th>
                    )}
                    {isSelectionView && (
                      <th
                        className="booking-venue-expand"
                        aria-label="Details"
                      />
                    )}
                    <th>Venue / Festival</th>
                    {/* Land · Region · Stadt framed by thin vertical lines,
                  as in Venues. */}
                    <th className="booking-group-start">Land</th>
                    <th>Region</th>
                    <th className="booking-group-end">Stadt</th>
                    <th>Kontakt</th>
                    {isSelectionView && <th>Status</th>}
                    {isSelectionView && (
                      <th className="booking-venue-note">Feedback</th>
                    )}
                    {isIntern && isSelectionView && (
                      <th
                        className="booking-venue-delete"
                        aria-label="Aus der Auswahl nehmen"
                      />
                    )}
                  </tr>
                </thead>
                <tbody>
                  {listedVenues.map((v) => {
                    const venueState = venueStateById.get(v.id);
                    const status = venueState?.status || "nicht_angeschrieben";
                    const statusInfo =
                      VENUE_STATUSES.find((s) => s.key === status) ||
                      VENUE_STATUSES[0];
                    // Zusage shows the gig's date (its show, which may have been
                    // moved in the Tourplan since); other statuses their stamp.
                    const statusDate =
                      (status === "zusage" && showAtVenue(v.id)?.show_date) ||
                      venueState?.contacted_on;
                    const zusageDraftHere = zusageDraft?.venueId === v.id;
                    // Every Auswahl row has the arrow: the Kommentar lives only
                    // in the unfolded info box (Feedback stays in its column).
                    const hasMore = isSelectionView;
                    const expanded = hasMore && expandedVenues.has(v.id);
                    return (
                      <Fragment key={v.id}>
                        <tr
                          id={`booking-venue-row-${v.id}`}
                          className={`entry-list-table-row ${isSelectionView && status === "absage" ? "booking-venue-row-declined" : ""}`}
                        >
                          {mailoutActive && (
                            <td className="booking-venue-select">
                              {/* ✓ = bekommt einen Entwurf, ✗ = nicht. Without
                              an address there is nothing to tick. */}
                              <button
                                type="button"
                                role="switch"
                                className="booking-presence booking-select-toggle"
                                aria-checked={mailout.venueIds.has(v.id)}
                                aria-label={`Mailout an ${v.name}`}
                                disabled={!v.contact_email?.trim()}
                                title={
                                  !v.contact_email?.trim()
                                    ? "Keine E-Mail-Adresse"
                                    : mailout.venueIds.has(v.id)
                                      ? "Kein Mailout an diese Venue"
                                      : "Mailout an diese Venue"
                                }
                                onClick={() => toggleMailoutVenue(v.id)}
                              >
                                {mailout.venueIds.has(v.id) ? (
                                  <Check size={15} strokeWidth={1.5} />
                                ) : (
                                  <X size={15} strokeWidth={1.5} />
                                )}
                              </button>
                            </td>
                          )}
                          {showVenueSwitch && (
                            <td className="booking-venue-select">
                              {/* Same thin ✓ / ✗ as Mail · Tel in Venues:
                            ✓ = in der Auswahl, ✗ = nicht. Click flips. */}
                              <button
                                type="button"
                                role="switch"
                                className="booking-presence booking-select-toggle"
                                aria-checked={selectedVenueIds.has(v.id)}
                                aria-label={`${v.name} in der Auswahl`}
                                title={
                                  selectedVenueIds.has(v.id)
                                    ? "Aus der Auswahl nehmen"
                                    : "Zur Auswahl hinzufügen"
                                }
                                onClick={() => handleToggleVenue(v.id)}
                              >
                                {selectedVenueIds.has(v.id) ? (
                                  <Check size={15} strokeWidth={1.5} />
                                ) : (
                                  <X size={15} strokeWidth={1.5} />
                                )}
                              </button>
                            </td>
                          )}
                          {isSelectionView && (
                            <td className="booking-venue-expand">
                              {hasMore && (
                                <button
                                  type="button"
                                  className="booking-presence booking-select-toggle"
                                  aria-expanded={expanded}
                                  aria-label={
                                    expanded
                                      ? "Infos zuklappen"
                                      : "Infos anzeigen (Kommentar, Feedback)"
                                  }
                                  onClick={() => toggleExpanded(v.id)}
                                >
                                  {expanded ? (
                                    <ChevronDown size={15} strokeWidth={1.5} />
                                  ) : (
                                    <ChevronRight size={15} strokeWidth={1.5} />
                                  )}
                                </button>
                              )}
                            </td>
                          )}
                          <td className="booking-venue-name">{v.name}</td>
                          <td className="booking-group-start">{v.country}</td>
                          <td>{v.canton}</td>
                          <td className="booking-group-end">{v.city}</td>
                          {/* Mail icon (if an address), Tel icon (if a number),
                        then the contact's name. */}
                          <td>
                            <span className="booking-venue-contact">
                              {v.contact_email && (
                                <a
                                  className="booking-link"
                                  href={`mailto:${v.contact_email}`}
                                  title={v.contact_email}
                                  aria-label={`E-Mail an ${v.contact_email}`}
                                >
                                  <Mail size={14} />
                                </a>
                              )}
                              {v.phone && (
                                <a
                                  className="booking-link"
                                  href={`tel:${v.phone.replace(/\s+/g, "")}`}
                                  title={v.phone}
                                  aria-label={`Anrufen: ${v.phone}`}
                                >
                                  <Phone size={14} />
                                </a>
                              )}
                              {v.contact_name}
                            </span>
                          </td>
                          {isSelectionView && (
                            <td
                              className={`booking-venue-status booking-status-${status}`}
                            >
                              {/* Status + date as one Themen badge, coloured
                              per status (STATUS_PILL). */}
                              <span
                                className={`entry-list-item-topic booking-status-pill ${STATUS_PILL[zusageDraftHere ? "zusage" : status]}`}
                              >
                                {isIntern ? (
                                  // The label is plain text (as wide as the
                                  // word, so "für …" follows right after);
                                  // the dropdown lies invisibly on top of it.
                                  <span className="booking-status-label">
                                    {
                                      (zusageDraftHere
                                        ? VENUE_STATUSES.find(
                                            (s) => s.key === "zusage",
                                          )
                                        : statusInfo
                                      ).label
                                    }
                                    <select
                                      className="booking-status-select"
                                      aria-label={`Status ${v.name}`}
                                      value={
                                        zusageDraftHere ? "zusage" : status
                                      }
                                      onChange={(e) =>
                                        handleStatusChange(v.id, e.target.value)
                                      }
                                    >
                                      {VENUE_STATUSES.map((s) => (
                                        <option key={s.key} value={s.key}>
                                          {s.label}
                                        </option>
                                      ))}
                                    </select>
                                  </span>
                                ) : (
                                  statusInfo.label
                                )}
                                {zusageDraftHere ? (
                                  <>
                                    <button
                                      type="button"
                                      ref={zusageAnchorRef}
                                      className="booking-status-date booking-zusage-change is-open"
                                      aria-haspopup="dialog"
                                      aria-expanded="true"
                                      onClick={closeZusage}
                                    >
                                      für {formatShortDate(zusageDraft.date)}
                                    </button>
                                    <DatePicker
                                      anchorRef={zusageAnchorRef}
                                      value={zusageDraft.date}
                                      rangeStart={project?.start_date}
                                      rangeEnd={project?.end_date}
                                      disabled={zusageBusy}
                                      label={`Datum der Show ${v.name}`}
                                      onSelect={confirmZusage}
                                      onClose={closeZusage}
                                    />
                                  </>
                                ) : (
                                  statusInfo.since &&
                                  statusDate &&
                                  (isIntern && status === "zusage" ? (
                                    <button
                                      type="button"
                                      className="booking-status-date booking-zusage-change"
                                      title="Datum der Show ändern"
                                      onClick={() =>
                                        setZusageDraft({
                                          venueId: v.id,
                                          date: statusDate,
                                        })
                                      }
                                    >
                                      {statusInfo.since}{" "}
                                      {formatShortDate(statusDate)}
                                    </button>
                                  ) : (
                                    <span className="booking-status-date">
                                      {statusInfo.since}{" "}
                                      {formatShortDate(statusDate)}
                                    </span>
                                  ))
                                )}
                              </span>
                            </td>
                          )}
                          {isSelectionView && (
                            <td className="booking-venue-note">
                              <NoteClip
                                text={venueState?.feedback}
                                onOverflowChange={(cut) =>
                                  reportOverflow(v.id, "feedback", cut)
                                }
                              >
                                {isIntern ? (
                                  <EditableField
                                    multiline
                                    label="Feedback"
                                    placeholder="—"
                                    value={venueState?.feedback}
                                    onSave={(feedback) =>
                                      saveVenueState(v.id, { feedback })
                                    }
                                  />
                                ) : (
                                  venueState?.feedback || "—"
                                )}
                              </NoteClip>
                            </td>
                          )}
                          {isIntern && isSelectionView && (
                            <td className="booking-venue-delete">
                              {/* Back to Alle Clubs (✗ there); Status and
                                  Feedback are kept for a later re-pick. */}
                              <button
                                type="button"
                                className="booking-presence booking-select-toggle"
                                title="Aus der Auswahl nehmen"
                                aria-label={`${v.name} aus der Auswahl nehmen`}
                                onClick={() => handleToggleVenue(v.id)}
                              >
                                <X size={15} strokeWidth={1.5} />
                              </button>
                            </td>
                          )}
                        </tr>
                        {expanded && (
                          <tr className="booking-venue-detail-row">
                            <td colSpan={11}>
                              {/* Same card as under a row in Venues. */}
                              <div className="booking-sheet booking-venue-detail booking-selection-detail">
                                <h2 className="booking-venue-detail-name">
                                  {v.name}
                                </h2>
                                {[
                                  ["Kommentar", "comment"],
                                  ["Feedback", "feedback"],
                                ].map(([label, key]) => (
                                  <section key={key}>
                                    <h3 className="booking-card-title">
                                      {label}
                                    </h3>
                                    <div className="booking-note-detail-text">
                                      {isIntern ? (
                                        <EditableField
                                          multiline
                                          label={label}
                                          value={venueState?.[key]}
                                          onSave={(value) =>
                                            saveVenueState(v.id, {
                                              [key]: value,
                                            })
                                          }
                                        />
                                      ) : (
                                        venueState?.[key] || "—"
                                      )}
                                    </div>
                                  </section>
                                ))}
                                {/* Read back from the connected mailbox
                                    (admins only, see mail-sync). */}
                                {isIntern &&
                                  mailByVenue.get(v.id)?.reply_at && (
                                    <section>
                                      <h3 className="booking-card-title">
                                        Letzte Antwort
                                      </h3>
                                      <p className="booking-muted mailout-reply-meta">
                                        {formatShortDate(
                                          swissIsoDate(
                                            mailByVenue.get(v.id).reply_at,
                                          ),
                                        )}
                                        {mailByVenue.get(v.id).reply_from &&
                                          ` · ${mailByVenue.get(v.id).reply_from}`}
                                        {mailByVenue.get(v.id).reply_subject &&
                                          ` · ${mailByVenue.get(v.id).reply_subject}`}
                                      </p>
                                      <div className="booking-note-detail-text mailout-reply-text">
                                        {mailByVenue.get(v.id).reply_text ||
                                          "—"}
                                      </div>
                                    </section>
                                  )}
                              </div>
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {/* Auswahl › Neues Mailout: drafts for the venues ticked in
                the Mailout column above. */}
            {isIntern &&
              isSelectionView &&
              (mailoutActive ? (
                <MailoutPanel
                  key={project.id}
                  project={project}
                  venues={listedVenues.filter((v) =>
                    mailout.venueIds.has(v.id),
                  )}
                  onClose={() => setMailout(null)}
                  onOpenMailout={onOpenMailout}
                  onOpenSettings={onOpenSettings}
                />
              ) : (
                <div className="mailout-open">
                  <button
                    type="button"
                    className="secondary"
                    onClick={startMailout}
                  >
                    <Send size={16} />
                    Neues Mailout
                  </button>
                </div>
              ))}
          </>
        ))}

      {project && tab?.key === "shows" && isIntern && (
        <div className="booking-shows-add">
          <button
            type="button"
            className="secondary booking-add-button"
            onClick={handleNewGig}
            disabled={creating}
          >
            <Plus size={14} />
            Neue Show
          </button>
        </div>
      )}

      {project && tab?.key === "shows" && projectShows.length === 0 && (
        <div className="entry-list-empty">
          <p>Dieses Projekt hat noch keine Shows.</p>
        </div>
      )}

      {/* Overview of the project's shows: Datum · Venue · Stadt. A row
          unfolds its info card (ShowCard) right below; one open at a time. */}
      {project && tab?.key === "shows" && projectShows.length > 0 && (
        <div className="card booking-shows-card">
          <table className="booking-shows-table">
            <thead>
              <tr>
                <th className="booking-shows-expand" aria-label="Details" />
                <th>Datum</th>
                <th>Venue</th>
                <th>Stadt</th>
                {isIntern && (
                  <th className="booking-shows-delete" aria-label="Löschen" />
                )}
              </tr>
            </thead>
            <tbody>
              {projectShows.map((show) => {
                const venue = venueById.get(show.venue_id);
                const hasTourplan = tabs.some((t) => t.key === "tourplan");
                const open = openShowId === show.id;
                const toggle = () => setOpenShowId(open ? null : show.id);
                return (
                  <Fragment key={show.id}>
                    <tr
                      className={`booking-shows-row-link ${open ? "is-open" : ""}`}
                      aria-expanded={open}
                      tabIndex={0}
                      onClick={toggle}
                      onKeyDown={(e) => {
                        if (e.target !== e.currentTarget) return;
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          toggle();
                        }
                      }}
                    >
                      <td className="booking-shows-expand">
                        {open ? (
                          <ChevronDown size={15} strokeWidth={1.5} />
                        ) : (
                          <ChevronRight size={15} strokeWidth={1.5} />
                        )}
                      </td>
                      <td className="booking-shows-date">
                        {formatDate(show.show_date)}
                      </td>
                      <td>{showTitle(show, venue) || "–"}</td>
                      <td>{venue?.city || "–"}</td>
                      {isIntern && (
                        <td className="booking-shows-delete">
                          <button
                            type="button"
                            title="Show löschen"
                            aria-label="Show löschen"
                            onClick={(e) => {
                              e.stopPropagation();
                              setPendingDelete({ show, venue });
                            }}
                          >
                            <Trash size={15} strokeWidth={1.5} />
                          </button>
                        </td>
                      )}
                    </tr>
                    {open && (
                      <tr className="booking-shows-detail-row">
                        <td colSpan={isIntern ? 5 : 4}>
                          <ShowCard
                            show={show}
                            venue={venue}
                            editable={isIntern}
                            onOpenTourplan={
                              hasTourplan
                                ? () => {
                                    setSelectedShowId(show.id);
                                    setActiveTab("tourplan");
                                  }
                                : undefined
                            }
                          />
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {loaded && projects.length === 0 && (
        <div className="entry-list-empty">
          <p>
            {isPastScope
              ? "Keine vergangenen Projekte."
              : mode === "intern"
                ? "Noch keine aktuellen Projekte in diesem Workspace."
                : "Du wurdest noch keinem aktuellen Projekt hinzugefügt."}
          </p>
        </div>
      )}

      {project && tab?.key === "tourplan" && projectShows.length === 0 && (
        <div className="entry-list-empty">
          <p>
            {isIntern
              ? "Dieses Projekt hat noch keine Gigs. Mit „+ Neuer Gig“ anlegen."
              : "Dieses Projekt hat noch keine Daten."}
          </p>
        </div>
      )}

      {tab?.key === "tourplan" && selectedShow && mode === "intern" && (
        <InternSheet
          key={selectedShow.id}
          show={selectedShow}
          venue={venueById.get(selectedShow.venue_id)}
          onPdf={() => handlePdf([selectedShow], false)}
          pdfBusy={pdfBusy}
          onMoved={(projectId) => setSelectedProjectId(projectId)}
          onDeleted={() => setSelectedShowId(null)}
        />
      )}

      {tab?.key === "tourplan" && selectedShow && mode === "public" && (
        <ShowDetail
          key={selectedShow.id}
          show={selectedShow}
          venue={venueById.get(selectedShow.venue_id)}
          onPdf={() => handlePdf([selectedShow], false)}
          pdfBusy={pdfBusy}
        />
      )}

      {isIntern && project && !tab && (
        <ProjectPanel key={project.id} project={project} />
      )}

      {pendingDelete && (
        <ConfirmDialog
          title="Show löschen?"
          message={`Bist du sicher, dass du die Show «${[
            formatDate(pendingDelete.show.show_date),
            showTitle(pendingDelete.show, pendingDelete.venue),
          ]
            .filter(Boolean)
            .join(
              " · ",
            )}» löschen möchtest? Das kann nicht rückgängig gemacht werden.`}
          busy={deleting}
          onConfirm={confirmDeleteShow}
          onCancel={cancelDeleteShow}
        />
      )}
    </div>
  );
}

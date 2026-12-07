"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  ArrowUpRight,
  ChevronDown,
  ChevronUp,
  ClipboardList,
  Flag,
  ListTodo,
  Minus,
  Pencil,
  Plus,
  Trash,
} from "lucide-react";
import toast from "react-hot-toast";
import { useTodosStore } from "../stores/useTodosStore";
import { useEventsStore } from "../stores/useEventsStore";
import { useEntriesStore } from "../stores/useEntriesStore";
import { useProjectsStore } from "../stores/useProjectsStore";
import { useBookingStore } from "../stores/useBookingStore";
import { useFinanceStore } from "../stores/useFinanceStore";
import ConfirmDialog from "./ConfirmDialog";
import { getRectScale, getViewportCssWidth } from "../../lib/appZoom";
import { formatMemberLabel } from "../../lib/memberName";
import "../../styles/timeline.css";
// Member/topic colour chips and the shared popup styling.
import "../../styles/entry-list.css";
import DateInput from "./DateInput";
import {
  PROJECT_KINDS,
  createProjectOfKind,
  projectKindLabel,
} from "@/lib/projectKinds";

// The strip spans a year back to three years ahead and scrolls sideways; the
// scope (this month → +X months) sets how much of it fills the frame, and
// the view opens on the current month. The scale is deliberately coarse: a
// month header and one divider per month, nothing finer — a line's exact date
// is written on its label, not read off the strip.
const MIN_SCOPE = 3;
const MAX_SCOPE = 24;
const SCOPE_STEP = 3;
const DEFAULT_SCOPE = 3;
// How far the strip can be scrolled: a year back, three years ahead.
const PAST_MONTHS = 12;
const FUTURE_MONTHS = 36;
const AVG_MONTH_DAYS = 30.44;

// Vertical layout: the month header on top, the project band, a small gap,
// then the zone of item labels.
const LABEL_ZONE_GAP = 12;
const MONTHS_ROW_H = 36;
// Extra breathing room at the top and bottom of the timeline body.
const BODY_PAD_Y = 12;
// Month header text: 0.95rem mono (~9.2px per character) with --space-2
// padding each side; used to pick full or short names. Keep in step with
// .timeline-month in timeline.css.
const MONTH_CHAR_PX = 9.2;
const MONTH_CHROME_X = 2 * 8;
// Projects sit in a band right under the month header, one bar per project;
// overlapping projects stack into extra rows. Item lines run through the band
// behind the bars, so it never reads as an empty strip.
const PROJECT_BAR_H = 22;
const PROJECT_ROW_GAP = 8;
// Room above the project band for the "Heute" tag at the top of the today
// line, so the bars don't cover it (.timeline-today-label in timeline.css).
const TODAY_TAG_H = 16;
// A label starts at its date with a coloured stripe and reads "dd. Titel" on
// exactly one line. Stacking reserves LABEL_WIDTH per label; a label then
// grows to LABEL_MAX_WIDTH (about ten digits more) unless the next label on
// its row starts earlier, and is cut off with "…" when longer.
// Keep these in step with .timeline-label in timeline.css: 0.9rem at
// line-height 1.25 (18px per line), --space-1 padding and a 2px border.
const LABEL_WIDTH = 176;
const LABEL_MAX_WIDTH = LABEL_WIDTH + 80;
// Half the stripe's width: the stripe is centred on the date.
const STRIPE_HALF = 4;
const LABEL_LINE_PX = 18;
const LABEL_CHROME_Y = 2 * 4 + 2 * 2;
const LABEL_HEIGHT = LABEL_LINE_PX + LABEL_CHROME_Y;
// Space kept between stacked labels, and between labels side by side.
const LABEL_GAP_Y = 8;
const LABEL_GAP_X = 8;
// Keep in step with .timeline-ziel-popover's width in timeline.css.
const POPOVER_WIDTH = 280;

// Art of a project: see lib/projectKinds (shared with Finanzen).

// The kinds of item on the timeline, in filter-bar order. All are shown by
// default; each can be toggled off in the filter bar.
const TYPES = ["entry", "todo", "ziel", "project"];
const DEFAULT_TYPES = ["entry", "todo", "ziel", "project"];
const TYPE_LABELS = {
  entry: "Traktanden",
  todo: "ToDos",
  ziel: "Ziele",
  project: "Projekte",
};

const MS_PER_DAY = 86400000;
const MONTH_NAMES = [
  "Januar",
  "Februar",
  "März",
  "April",
  "Mai",
  "Juni",
  "Juli",
  "August",
  "September",
  "Oktober",
  "November",
  "Dezember",
];
const MONTH_SHORT = [
  "Jan",
  "Feb",
  "Mär",
  "Apr",
  "Mai",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Okt",
  "Nov",
  "Dez",
];

const startOfToday = () => {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate());
};

// Local-midnight date from a DB `scheduled` value (YYYY-MM-DD).
const parseIsoDate = (iso) => {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
};

// Calendar-day difference; rounding absorbs DST offsets.
const dayDiff = (from, to) => Math.round((to - from) / MS_PER_DAY);

const formatDate = (iso) =>
  parseIsoDate(iso).toLocaleDateString("de-DE", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });

// A label's text: the day of the month in front of the title, e.g.
// "05. Tour-Budget". The month is already given by the strip's header.
const labelText = (item) => `${item.iso.slice(8, 10)}. ${item.title || ""}`;

// The distinct assignees of a (possibly merged) todo item, in first-seen order.
const todoAssignees = (item) => {
  const seen = new Set();
  const names = [];
  for (const todo of item.todos) {
    const key = normalizeMemberKey(todo.assignee);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    names.push(todo.assignee);
  }
  return names;
};

// The topic shared by all todos of a merged item, or null if they differ.
const todoTopic = (item) => {
  const topic = item.todo.topic || null;
  return item.todos.every((t) => (t.topic || null) === topic) ? topic : null;
};

// Same member colour hash + display casing as the ToDo table.
const normalizeMemberKey = (name) => (name || "").trim().toLowerCase();
const getMemberColorClass = (name) => {
  const key = normalizeMemberKey(name);
  if (!key) return "";
  let hash = 0;
  for (let i = 0; i < key.length; i++) {
    hash = (hash * 31 + key.charCodeAt(i)) | 0;
  }
  return `entry-list-item-topic-c${Math.abs(hash) % 10}`;
};
const formatMemberName = (name) =>
  normalizeMemberKey(name)
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");

// Identical hash to EntryList.getTopicColorClass (raw string, not normalised)
// so a traktandum's line matches its topic chip in the entry list.
const getTopicColorClass = (topic) => {
  if (!topic) return "";
  let hash = 0;
  for (let i = 0; i < topic.length; i++) {
    hash = (hash * 31 + topic.charCodeAt(i)) | 0;
  }
  return `entry-list-item-topic-c${Math.abs(hash) % 10}`;
};

// `crossWorkspace`: the Dashboard's Timeline — every workspace at once, fed
// with `data` from /api/dashboard/timeline instead of the workspace stores.
// Each title ends in "(Workspace)"; nothing is created or edited here, a
// click opens the spot in its workspace (`onOpenTarget(target, workspaceId)`,
// targets as in lib/jump). Just the strip: no Übersicht table below it.
export default function Timeline({
  onOpenEntry,
  crossWorkspace = false,
  data = null,
  onOpenTarget,
}) {
  // *** VARIABLES ***
  const storeTodos = useTodosStore((state) => state.todos);
  const todosLoading = useTodosStore((state) => state.loading);
  const ensureTodos = useTodosStore((state) => state.ensureTodos);
  const storeEvents = useEventsStore((state) => state.events);
  const eventsLoading = useEventsStore((state) => state.loading);
  const ensureEvents = useEventsStore((state) => state.ensureEvents);
  const addEvent = useEventsStore((state) => state.addEvent);
  const updateEvent = useEventsStore((state) => state.updateEvent);
  const deleteEvent = useEventsStore((state) => state.deleteEvent);
  const storeEntries = useEntriesStore((state) => state.entries);
  const entriesLoading = useEntriesStore((state) => state.loading);
  const ensureEntries = useEntriesStore((state) => state.ensureEntries);
  const storeProjects = useProjectsStore((state) => state.projects);
  const projectsLoading = useProjectsStore((state) => state.loading);
  const ensureProjects = useProjectsStore((state) => state.ensureProjects);
  const addProject = useProjectsStore((state) => state.addProject);
  const updateProject = useProjectsStore((state) => state.updateProject);
  const deleteProject = useProjectsStore((state) => state.deleteProject);
  const deleteBookingProject = useBookingStore((state) => state.deleteProject);
  const bookingShows = useBookingStore((state) => state.shows);
  // The project popover's "Löschen" asks first (ConfirmDialog).
  const [confirmProjectDelete, setConfirmProjectDelete] = useState(false);
  const [deletingProject, setDeletingProject] = useState(false);
  const cancelProjectDelete = useCallback(
    () => setConfirmProjectDelete(false),
    [],
  );
  // Booking projects with a Zeitraum are drawn as project bars too.
  const storeBookingProjects = useBookingStore((state) => state.projects);
  const ensureBooking = useBookingStore((state) => state.ensureBooking);
  const createBookingProject = useBookingStore((state) => state.createProject);
  const updateBookingProject = useBookingStore((state) => state.updateProject);

  // Dashboard: the same lists across all workspaces, each title tagged with
  // its workspace, e.g. "Tour-Budget (Band)".
  const crossData = useMemo(() => {
    if (!crossWorkspace) return null;
    const wsName = new Map((data?.workspaces || []).map((w) => [w.id, w.name]));
    const tag = (text, row) => {
      const name = wsName.get(row.workspace_id);
      return name ? `${text || ""} (${name})` : text;
    };
    return {
      todos: (data?.todos || []).map((t) => ({ ...t, title: tag(t.title, t) })),
      events: (data?.events || []).map((e) => ({
        ...e,
        title: tag(e.title, e),
      })),
      entries: (data?.entries || []).map((e) => ({
        ...e,
        item_title: tag(e.item_title, e),
      })),
      projects: (data?.projects || []).map((p) => ({
        ...p,
        name: tag(p.name, p),
      })),
      bookingProjects: (data?.bookingProjects || []).map((p) => ({
        ...p,
        name: tag(p.name, p),
      })),
    };
  }, [crossWorkspace, data]);
  const todos = crossData ? crossData.todos : storeTodos;
  const events = crossData ? crossData.events : storeEvents;
  const entries = crossData ? crossData.entries : storeEntries;
  const projects = crossData ? crossData.projects : storeProjects;
  const bookingProjects = crossData
    ? crossData.bookingProjects
    : storeBookingProjects;

  const [scopeMonths, setScopeMonths] = useState(DEFAULT_SCOPE);
  // Which item types are shown, on the strip and in the overview alike.
  const [activeTypes, setActiveTypes] = useState(() => new Set(DEFAULT_TYPES));
  const [viewWidth, setViewWidth] = useState(0);
  const [showPast, setShowPast] = useState(false);
  // The row picked in the overview table: its line stays highlighted.
  const [selectedKey, setSelectedKey] = useState(null);
  // "+ Ziel" popup (workspace-only Ziel, no traktandum).
  const [showZielForm, setShowZielForm] = useState(false);
  const [zielTitle, setZielTitle] = useState("");
  const [zielDate, setZielDate] = useState("");
  // Edit popover for a workspace-only Ziel: draft fields + anchor position.
  const [editingZiel, setEditingZiel] = useState(null);
  // "+ Projekt" popup: a name and an inclusive date span.
  const [showProjectForm, setShowProjectForm] = useState(false);
  const [projectName, setProjectName] = useState("");
  const [projectStart, setProjectStart] = useState("");
  const [projectEnd, setProjectEnd] = useState("");
  const [projectKind, setProjectKind] = useState("sonstige");
  // "Nicht in Buchhaltung": keeps the project out of Finanzen ›
  // Projektbuchhaltung (every other project shows up there).
  const [projectExcludeLedger, setProjectExcludeLedger] = useState(false);
  // Edit popover for a project bar, same shape as editingZiel.
  const [editingProject, setEditingProject] = useState(null);
  const stripRef = useRef(null);

  const today = useMemo(() => startOfToday(), []);
  const todayIso = useMemo(() => {
    const y = today.getFullYear();
    const m = String(today.getMonth() + 1).padStart(2, "0");
    const d = String(today.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }, [today]);

  // *** FUNCTIONS/HANDLERS ***
  useEffect(() => {
    if (crossWorkspace) return;
    ensureTodos();
    ensureEvents();
    ensureEntries();
    ensureProjects();
    ensureBooking();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Track the strip's width so the range always fills it exactly.
  useEffect(() => {
    const el = stripRef.current;
    if (!el) return undefined;
    const observer = new ResizeObserver(() => setViewWidth(el.clientWidth));
    observer.observe(el);
    setViewWidth(el.clientWidth);
    return () => observer.disconnect();
  }, []);

  // Whole months from PAST_MONTHS back to FUTURE_MONTHS ahead, so the month
  // header never shows a partial month. The strip scrolls sideways through
  // this range; `scope` only sets how many months fit the frame at once.
  const range = useMemo(() => {
    const start = new Date(
      today.getFullYear(),
      today.getMonth() - PAST_MONTHS,
      1,
    );
    const end = new Date(
      today.getFullYear(),
      today.getMonth() + FUTURE_MONTHS + 1,
      0,
    );
    return { start, end, totalDays: dayDiff(start, end) + 1 };
  }, [today]);
  // Day index of the 1st of the current month: where the view opens.
  const currentMonthIndex = useMemo(
    () =>
      dayDiff(range.start, new Date(today.getFullYear(), today.getMonth(), 1)),
    [range, today],
  );

  // The frame shows the current month plus `scope` more, at an average
  // month length, and the strip is as wide as the whole range at that scale.
  const visibleDays = (scopeMonths + 1) * AVG_MONTH_DAYS;
  const pxPerDay = viewWidth > 0 ? viewWidth / visibleDays : 4;
  const stripWidth = range.totalDays * pxPerDay;

  // The day at the frame's left edge, kept across zoom and resize so the
  // view doesn't jump. Starts at the current month.
  const leftDayRef = useRef(null);
  // Same day as state, rounded, so the header knows which month is leftmost
  // and can put the year there.
  const [leftDay, setLeftDay] = useState(currentMonthIndex);
  useLayoutEffect(() => {
    const el = stripRef.current;
    if (!el || viewWidth === 0) return;
    if (leftDayRef.current === null) leftDayRef.current = currentMonthIndex;
    el.scrollLeft = leftDayRef.current * pxPerDay;
  }, [pxPerDay, viewWidth, currentMonthIndex]);

  const handleStripScroll = () => {
    const el = stripRef.current;
    if (!el || viewWidth === 0) return;
    leftDayRef.current = el.scrollLeft / pxPerDay;
    setLeftDay(Math.round(leftDayRef.current));
    // Popovers are placed in viewport coordinates and would drift off their
    // item, so they close once the strip moves.
    setEditingZiel(null);
    setEditingProject(null);
  };

  // A vertical mouse wheel over the month header scrolls through the
  // months. Only there, so the wheel over the rest still scrolls the page.
  // Attached natively because React's wheel listener is passive.
  const monthsRef = useRef(null);
  useEffect(() => {
    const header = monthsRef.current;
    const el = stripRef.current;
    if (!header || !el) return undefined;
    const onWheel = (e) => {
      if (Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
      e.preventDefault();
      el.scrollLeft += e.deltaY;
    };
    header.addEventListener("wheel", onWheel, { passive: false });
    return () => header.removeEventListener("wheel", onWheel);
  }, []);

  const scrollToToday = () => {
    const el = stripRef.current;
    if (!el) return;
    el.scrollTo({ left: currentMonthIndex * pxPerDay, behavior: "smooth" });
  };

  const months = useMemo(() => {
    const out = [];
    const cursor = new Date(range.start);
    while (cursor <= range.end) {
      const dayCount = new Date(
        cursor.getFullYear(),
        cursor.getMonth() + 1,
        0,
      ).getDate();
      out.push({
        month: cursor.getMonth(),
        year: cursor.getFullYear(),
        dayCount,
        startIndex: dayDiff(range.start, cursor),
      });
      cursor.setMonth(cursor.getMonth() + 1);
    }
    return out;
  }, [range]);

  // Timeline projects (Sonstige) plus booking projects that have a Zeitraum.
  // `key` is unique across both tables; `source` says where edits go.
  const allProjects = useMemo(
    () => [
      ...projects.map((p) => ({
        ...p,
        key: `t-${p.id}`,
        source: "timeline",
        kind: p.kind || "sonstige",
      })),
      ...bookingProjects
        .filter((p) => p.start_date && p.end_date)
        .map((p) => ({ ...p, key: `b-${p.id}`, source: "booking" })),
    ],
    [projects, bookingProjects],
  );

  // Projects overlapping the visible range, clipped to it, packed into rows so
  // that bars running at the same time never overlap.
  const { projectBars, projectRowCount } = useMemo(() => {
    if (!activeTypes.has("project")) {
      return { projectBars: [], projectRowCount: 0 };
    }
    const lastIndex = range.totalDays - 1;
    const visible = allProjects
      .map((project) => ({
        project,
        startIndex: dayDiff(range.start, parseIsoDate(project.start_date)),
        endIndex: dayDiff(range.start, parseIsoDate(project.end_date)),
      }))
      .filter((bar) => bar.endIndex >= 0 && bar.startIndex <= lastIndex)
      .sort(
        (a, b) =>
          a.startIndex - b.startIndex ||
          b.endIndex - a.endIndex ||
          a.project.name.localeCompare(b.project.name),
      );
    const rowEnds = [];
    const bars = visible.map((bar) => {
      let row = rowEnds.findIndex((end) => end < bar.startIndex);
      if (row === -1) {
        row = rowEnds.length;
        rowEnds.push(0);
      }
      rowEnds[row] = bar.endIndex;
      const from = Math.max(bar.startIndex, 0);
      const to = Math.min(bar.endIndex, lastIndex);
      return {
        ...bar,
        row,
        left: from * pxPerDay,
        width: (to - from + 1) * pxPerDay,
      };
    });
    return { projectBars: bars, projectRowCount: rowEnds.length };
  }, [allProjects, activeTypes, range, pxPerDay]);

  const projectBandHeight =
    projectRowCount > 0
      ? TODAY_TAG_H +
        projectRowCount * (PROJECT_BAR_H + PROJECT_ROW_GAP) +
        PROJECT_ROW_GAP
      : 0;
  // Where the open space for the item lines begins: below the month header
  // and the project band.
  const headerHeight = MONTHS_ROW_H + BODY_PAD_Y + projectBandHeight;

  const entriesById = useMemo(
    () => new Map(entries.map((entry) => [entry.id, entry])),
    [entries],
  );

  // Merge the scheduled traktanden, todos and Ziele the filter bar leaves
  // active into positioned items, and stack their hanging labels so they never
  // overlap.
  const { items, labelZoneHeight } = useMemo(() => {
    const list = [];
    // Identical todos (same title, same day — e.g. one per member) are shown
    // once; `todos` holds every member's copy, `todo` the first as stand-in.
    const todoGroups = new Map();
    for (const todo of activeTypes.has("todo") ? todos : []) {
      if (!todo.scheduled) continue;
      const index = dayDiff(range.start, parseIsoDate(todo.scheduled));
      if (index < 0 || index >= range.totalDays) continue;
      const groupKey = `${todo.scheduled}\u0000${(todo.title || "").trim()}`;
      const group = todoGroups.get(groupKey);
      if (group) {
        group.todos.push(todo);
        continue;
      }
      const item = {
        key: `todo-${todo.id}`,
        type: "todo",
        todo,
        todos: [todo],
        title: todo.title,
        iso: todo.scheduled,
        index,
      };
      todoGroups.set(groupKey, item);
      list.push(item);
    }
    for (const event of activeTypes.has("ziel") ? events : []) {
      const index = dayDiff(range.start, parseIsoDate(event.scheduled));
      if (index < 0 || index >= range.totalDays) continue;
      list.push({
        key: `ziel-${event.id}`,
        type: "ziel",
        event,
        title: event.title,
        iso: event.scheduled,
        index,
      });
    }
    // Archiving a traktandum takes it off the timeline.
    for (const entry of activeTypes.has("entry") ? entries : []) {
      if (!entry.scheduled || entry.archived) continue;
      const index = dayDiff(range.start, parseIsoDate(entry.scheduled));
      if (index < 0 || index >= range.totalDays) continue;
      list.push({
        key: `entry-${entry.id}`,
        type: "entry",
        entry,
        title: entry.item_title,
        iso: entry.scheduled,
        index,
      });
    }
    list.sort(
      (a, b) =>
        a.iso.localeCompare(b.iso) || (a.title || "").localeCompare(b.title),
    );

    // Labels are stacked by pixel offset: each goes to the highest spot
    // where it clears every label it overlaps horizontally.
    const stacked = [];
    const placed = list.map((item) => {
      const x = (item.index + 0.5) * pxPerDay;
      const text = labelText(item);
      const labelHeight = LABEL_HEIGHT;
      // The stripe at the label's left edge marks the date, so the label
      // starts there; only near the right end is it pulled back in.
      const labelLeft = Math.min(
        Math.max(x - STRIPE_HALF, 0),
        Math.max(stripWidth - LABEL_WIDTH, 0),
      );
      const neighbours = stacked.filter(
        (other) =>
          other.left < labelLeft + LABEL_WIDTH + LABEL_GAP_X &&
          labelLeft < other.left + LABEL_WIDTH + LABEL_GAP_X,
      );
      const candidates = [0, ...neighbours.map((o) => o.bottom + LABEL_GAP_Y)];
      const labelOffset = Math.min(
        ...candidates.filter((top) =>
          neighbours.every(
            (o) =>
              top + labelHeight + LABEL_GAP_Y <= o.top ||
              top >= o.bottom + LABEL_GAP_Y,
          ),
        ),
      );
      stacked.push({
        left: labelLeft,
        top: labelOffset,
        bottom: labelOffset + labelHeight,
      });
      return { ...item, x, text, labelLeft, labelOffset };
    });
    // Each label may run on up to LABEL_MAX_WIDTH, but stops short of the
    // next label on its row and of the strip's right end.
    for (const item of placed) {
      let limit = Math.min(LABEL_MAX_WIDTH, stripWidth - item.labelLeft);
      for (const other of placed) {
        if (other.labelOffset !== item.labelOffset) continue;
        if (other.labelLeft <= item.labelLeft) continue;
        limit = Math.min(limit, other.labelLeft - LABEL_GAP_X - item.labelLeft);
      }
      item.labelWidth = Math.max(limit, LABEL_WIDTH);
    }
    const zoneHeight = Math.max(0, ...stacked.map((o) => o.bottom)) + 8;
    return {
      items: placed,
      labelZoneHeight: Math.max(zoneHeight, LABEL_HEIGHT + 8),
    };
  }, [todos, events, entries, activeTypes, range, pxPerDay, stripWidth]);

  const todayX = (dayDiff(range.start, today) + 0.5) * pxPerDay;

  // Deselecting the last active type would leave an empty timeline with no way
  // back that reads as broken, so the last one stays on.
  const handleToggleType = (type) => {
    setEditingZiel(null);
    setEditingProject(null);
    setActiveTypes((prev) => {
      const next = new Set(prev);
      if (next.has(type)) {
        if (next.size === 1) return prev;
        next.delete(type);
      } else {
        next.add(type);
      }
      return next;
    });
  };

  const handleScope = (delta) => {
    setEditingZiel(null);
    setEditingProject(null);
    setScopeMonths((prev) =>
      Math.min(MAX_SCOPE, Math.max(MIN_SCOPE, prev + delta)),
    );
  };

  const openEntryFor = (entryId) => {
    const entry = entryId ? entriesById.get(entryId) : null;
    if (entry) onOpenEntry(entry);
  };

  // Jump/edit: todos and traktandum-Ziele open their traktandum; only
  // workspace-only Ziele open the edit popover (linked ones are owned by
  // their /ziel marker in the notes). Reached by clicking an item's label on
  // the strip, or the action button at the end of an overview row.
  // Dashboard: open the spot in the item's own workspace — its traktandum
  // (Alle Traktanden once it has notes, else Offene Traktanden), the ToDo
  // list for a free todo, the workspace's Timeline for a free Ziel.
  const openInWorkspace = (item) => {
    const row =
      item.type === "entry"
        ? item.entry
        : item.type === "todo"
          ? item.todo
          : item.event;
    const entryView = (hasContent) => (hasContent ? "list" : "unbearbeitet");
    let target;
    if (item.type === "entry") {
      target = {
        kind: "view",
        view: entryView(Boolean(item.entry.content)),
        entryId: item.entry.id,
      };
    } else if (item.type === "todo") {
      const entryId = todoEntryId(item);
      const linked = item.todos.find((todo) => todo.entry_id);
      target = entryId
        ? {
            kind: "view",
            view: entryView(linked.entry_has_content),
            entryId,
          }
        : { kind: "view", view: "todo" };
    } else if (item.event.entry_id) {
      // A Ziel from a /ziel marker: its traktandum has notes.
      const entry = entriesById.get(item.event.entry_id);
      target = {
        kind: "view",
        view: entry ? entryView(Boolean(entry.content)) : "list",
        entryId: item.event.entry_id,
      };
    } else {
      target = { kind: "view", view: "timeline" };
    }
    onOpenTarget?.(target, row.workspace_id);
  };

  const handleItemClick = (item) => {
    if (crossWorkspace) {
      openInWorkspace(item);
      return;
    }
    if (item.type === "entry") {
      onOpenEntry(item.entry);
      return;
    }
    if (item.type === "todo") {
      openEntryFor(todoEntryId(item));
      return;
    }
    if (item.event.entry_id) {
      openEntryFor(item.event.entry_id);
      return;
    }
    // The popover lives outside the strip (whose overflow would clip it), so
    // it is placed in viewport coordinates: over the item's line, clamped to
    // stay fully on screen.
    setEditingProject(null);
    const el = stripRef.current;
    const rect = el?.getBoundingClientRect();
    // Rect space -> zoomed CSS px (engines differ, see lib/appZoom.js).
    const s = getRectScale(el);
    const viewportW = getViewportCssWidth();
    const anchorX = rect ? rect.left / s + item.x - el.scrollLeft : 0;
    setEditingZiel({
      id: item.event.id,
      title: item.event.title,
      scheduled: item.event.scheduled,
      left: Math.max(
        8,
        Math.min(anchorX - POPOVER_WIDTH / 2, viewportW - POPOVER_WIDTH - 8),
      ),
      top: rect ? rect.top / s + headerHeight + 8 : 80,
    });
  };

  const handleZielFormSubmit = async (e) => {
    e.preventDefault();
    if (!zielTitle.trim() || !zielDate) return;
    try {
      await addEvent({ title: zielTitle.trim(), scheduled: zielDate });
      toast.success("Ziel erstellt");
      setShowZielForm(false);
    } catch (error) {
      toast.error("Ziel konnte nicht erstellt werden");
    }
  };

  const handleZielSave = async (e) => {
    e.preventDefault();
    if (!editingZiel.title.trim() || !editingZiel.scheduled) return;
    try {
      await updateEvent(editingZiel.id, {
        title: editingZiel.title.trim(),
        scheduled: editingZiel.scheduled,
      });
      setEditingZiel(null);
      toast.success("Ziel aktualisiert");
    } catch (error) {
      toast.error("Ziel konnte nicht aktualisiert werden");
    }
  };

  const handleZielDelete = async () => {
    if (!confirm("Ziel wirklich löschen?")) return;
    try {
      await deleteEvent(editingZiel.id);
      setEditingZiel(null);
      toast.success("Ziel gelöscht");
    } catch (error) {
      toast.error("Ziel konnte nicht gelöscht werden");
    }
  };

  const handleProjectFormSubmit = async (e) => {
    e.preventDefault();
    if (!projectName.trim() || !projectStart || !projectEnd) return;
    if (projectEnd < projectStart) {
      toast.error("Ende liegt vor dem Start");
      return;
    }
    try {
      // Tour / Konzertphase / Show: a booking project, shown in the Booking
      // app; the other kinds stay timeline projects.
      await createProjectOfKind(
        {
          name: projectName.trim(),
          kind: projectKind,
          start_date: projectStart,
          end_date: projectEnd,
          exclude_from_ledger: projectExcludeLedger,
        },
        { addProject, createBookingProject },
      );
      toast.success("Projekt erstellt");
      setShowProjectForm(false);
    } catch (error) {
      toast.error("Projekt konnte nicht erstellt werden");
    }
  };

  // Same placement as the Ziel popover: viewport coordinates under the
  // clicked bar, clamped to stay fully on screen.
  const handleProjectClick = (bar, e) => {
    if (crossWorkspace) {
      onOpenTarget?.(
        { kind: "view", view: "timeline" },
        bar.project.workspace_id,
      );
      return;
    }
    setEditingZiel(null);
    const rect = e.currentTarget.getBoundingClientRect();
    // At the click for a mouse; keyboard events carry no pointer position, so
    // the bar's centre (within the viewport) stands in.
    // Rect/clientX space -> zoomed CSS px (engines differ, see lib/appZoom.js).
    const s = getRectScale(e.currentTarget);
    const viewportW = getViewportCssWidth();
    const anchorX =
      e.clientX != null
        ? e.clientX / s
        : (Math.max(rect.left / s, 0) + Math.min(rect.right / s, viewportW)) /
          2;
    setEditingProject({
      id: bar.project.id,
      key: bar.project.key,
      source: bar.project.source,
      kind: bar.project.kind,
      name: bar.project.name,
      start_date: bar.project.start_date,
      end_date: bar.project.end_date,
      exclude_from_ledger: Boolean(bar.project.exclude_from_ledger),
      left: Math.max(
        8,
        Math.min(anchorX - POPOVER_WIDTH / 2, viewportW - POPOVER_WIDTH - 8),
      ),
      top: rect.bottom / s + 8,
    });
  };

  const handleProjectSave = async (e) => {
    e.preventDefault();
    const { id, source, name, start_date, end_date, exclude_from_ledger } =
      editingProject;
    if (!name.trim() || !start_date || !end_date) return;
    if (end_date < start_date) {
      toast.error("Ende liegt vor dem Start");
      return;
    }
    const updates = {
      name: name.trim(),
      start_date,
      end_date,
      exclude_from_ledger,
    };
    try {
      if (source === "booking") await updateBookingProject(id, updates);
      else await updateProject(id, updates);
      setEditingProject(null);
      toast.success("Projekt aktualisiert");
    } catch (error) {
      toast.error("Projekt konnte nicht aktualisiert werden");
    }
  };

  // Timeline and Booking projects alike (a Booking one with its shows).
  // Finanzen reloads: the ledger project went too, or stays on its own when
  // it has Buchungen.
  const handleProjectDelete = async () => {
    setDeletingProject(true);
    try {
      if (editingProject.source === "booking") {
        await deleteBookingProject(editingProject.id);
      } else {
        await deleteProject(editingProject.id);
      }
      const finance = useFinanceStore.getState();
      if (finance.loaded) {
        finance.fetchFinance({ silent: true }).catch(() => {});
      }
      setConfirmProjectDelete(false);
      setEditingProject(null);
      toast.success("Projekt gelöscht");
    } catch (error) {
      toast.error("Projekt konnte nicht gelöscht werden");
    } finally {
      setDeletingProject(false);
    }
  };

  const projectShowCount =
    editingProject?.source === "booking"
      ? bookingShows.filter((sh) => sh.project_id === editingProject.id).length
      : 0;

  const upcomingItems = useMemo(
    () => items.filter((item) => item.iso >= todayIso),
    [items, todayIso],
  );
  const pastItems = useMemo(
    () =>
      items
        .filter((item) => item.iso < todayIso)
        .sort((a, b) => b.iso.localeCompare(a.iso)),
    [items, todayIso],
  );

  // Ziele have one fixed colour; todos follow their member, traktanden their
  // topic — each matching the chips those rows show elsewhere in the app.
  const itemColorClass = (item) => {
    if (item.type === "ziel") return "timeline-ziel-color";
    if (item.type === "entry") return getTopicColorClass(item.entry.topic);
    // A todo shared by several members has no single member colour.
    const assignees = todoAssignees(item);
    return assignees.length > 1
      ? "timeline-shared-color"
      : getMemberColorClass(assignees[0]);
  };
  // A merged todo counts as done once every member's copy is done.
  const isDone = (item) =>
    item.type === "todo" && item.todos.every((todo) => todo.done);
  // The traktandum a (merged) todo was authored in, if any.
  const todoEntryId = (item) =>
    item.todos.find((todo) => todo.entry_id)?.entry_id || null;

  const loading = crossWorkspace
    ? !data
    : todosLoading || eventsLoading || entriesLoading || projectsLoading;

  // A row click highlights the item's line on the strip. Jumping to the
  // traktandum (or editing a free Ziel) lives on the action button, so the
  // two don't fight over the same click.
  const handleRowClick = (item) => {
    setSelectedKey(item.key);
    // Bring the item into view when it is scrolled off the strip.
    const el = stripRef.current;
    if (!el) return;
    const x = (dayDiff(range.start, parseIsoDate(item.iso)) + 0.5) * pxPerDay;
    if (x < el.scrollLeft || x + LABEL_WIDTH > el.scrollLeft + el.clientWidth) {
      el.scrollTo({ left: x - el.clientWidth / 3, behavior: "smooth" });
    }
  };

  const renderRow = (item) => {
    // A traktandum is its own target; todos and marker-Ziele point at the one
    // they were authored in.
    const linkedEntry =
      item.type === "entry"
        ? item.entry
        : item.type === "todo"
          ? todoEntryId(item) && entriesById.get(todoEntryId(item))
          : item.event.entry_id && entriesById.get(item.event.entry_id);
    // Dashboard: only scheduled traktanden are loaded, so a link counts by
    // its id; every row can be opened in its workspace.
    const canOpenEntry = crossWorkspace
      ? item.type === "entry" ||
        (item.type === "todo"
          ? Boolean(todoEntryId(item))
          : Boolean(item.event.entry_id))
      : Boolean(linkedEntry);
    // Free Ziele (no traktandum) are edited right on the timeline.
    const canEditZiel =
      !crossWorkspace && item.type === "ziel" && !item.event.entry_id;
    const canOpenWorkspace = crossWorkspace && !canOpenEntry;
    const topic =
      item.type === "entry"
        ? item.entry.topic
        : item.type === "todo"
          ? todoTopic(item)
          : null;
    const assignees = item.type === "todo" ? todoAssignees(item) : [];
    return (
      <tr
        key={item.key}
        className={`timeline-table-row${isDone(item) ? " timeline-table-row-done" : ""}${selectedKey === item.key ? " timeline-table-row-selected" : ""}`}
        onClick={() => handleRowClick(item)}
      >
        <td>{formatDate(item.iso)}</td>
        <td>{item.title}</td>
        <td>
          {assignees.length > 0 ? (
            <span className="timeline-table-assignees">
              {assignees.map((name) => (
                <span
                  key={name}
                  className={`entry-list-item-topic member-label ${getMemberColorClass(name)}`}
                  title={formatMemberName(name)}
                >
                  {formatMemberLabel(name)}
                </span>
              ))}
            </span>
          ) : (
            "-"
          )}
        </td>
        <td>
          {topic ? (
            <span
              className={`entry-list-item-topic ${getTopicColorClass(topic)}`}
            >
              {topic}
            </span>
          ) : (
            "-"
          )}
        </td>
        <td>
          <span className="timeline-table-type">
            {item.type === "ziel" ? (
              <Flag size={13} />
            ) : item.type === "entry" ? (
              <ClipboardList size={13} />
            ) : (
              <ListTodo size={13} />
            )}
            {item.type === "ziel"
              ? "Ziel"
              : item.type === "entry"
                ? "Traktandum"
                : "ToDo"}
          </span>
        </td>
        <td
          className="timeline-table-td-actions"
          onClick={(e) => e.stopPropagation()}
        >
          {(canOpenEntry || canEditZiel || canOpenWorkspace) && (
            <button
              type="button"
              className="secondary"
              title={
                canOpenEntry
                  ? "Zum Traktandum"
                  : canOpenWorkspace
                    ? "Im Workspace öffnen"
                    : "Ziel bearbeiten"
              }
              onClick={() => {
                setSelectedKey(item.key);
                handleItemClick(item);
              }}
            >
              {canOpenEntry ? (
                <ClipboardList size={16} />
              ) : canOpenWorkspace ? (
                <ArrowUpRight size={16} />
              ) : (
                <Pencil size={16} />
              )}
            </button>
          )}
        </td>
      </tr>
    );
  };

  const renderTable = (list) => (
    <table className="timeline-table">
      <thead>
        <tr>
          <th className="table-header-cell">Geplant</th>
          <th className="table-header-cell">Titel</th>
          <th className="table-header-cell">Für</th>
          <th className="table-header-cell">Thema</th>
          <th className="table-header-cell">Typ</th>
          <th className="table-header-cell"></th>
        </tr>
      </thead>
      <tbody>{list.map(renderRow)}</tbody>
    </table>
  );

  // return (JSX)
  return (
    <div className="timeline">
      {/* On the Dashboard the card title stands in for the heading. */}
      {!crossWorkspace && (
        <div className="timeline-toolbar">
          <h2 className="section-title">Timeline</h2>
        </div>
      )}

      <div className="timeline-filter-row">
        <div className="timeline-controls">
          <button type="button" className="secondary" onClick={scrollToToday}>
            Heute
          </button>
          {!crossWorkspace && (
            <>
              <button
                type="button"
                className="secondary"
                onClick={() => {
                  setZielTitle("");
                  setZielDate("");
                  setShowProjectForm(false);
                  setShowZielForm((v) => !v);
                }}
              >
                + Ziel
              </button>
              <button
                type="button"
                className="secondary"
                onClick={() => {
                  setProjectName("");
                  setProjectStart("");
                  setProjectEnd("");
                  setProjectKind("sonstige");
                  setProjectExcludeLedger(false);
                  setShowZielForm(false);
                  setShowProjectForm((v) => !v);
                }}
              >
                + Projekt
              </button>
            </>
          )}
          <div className="timeline-filter member-toggle-group">
            {TYPES.map((type) => (
              <button
                key={type}
                type="button"
                className={`member-toggle${activeTypes.has(type) ? " member-toggle-selected" : ""}`}
                aria-pressed={activeTypes.has(type)}
                onClick={() => handleToggleType(type)}
              >
                {TYPE_LABELS[type]}
              </button>
            ))}
          </div>
        </div>

        <div className="timeline-scope">
          <button
            type="button"
            className="secondary"
            aria-label="Zeitraum verkleinern"
            disabled={scopeMonths <= MIN_SCOPE}
            onClick={() => handleScope(-SCOPE_STEP)}
          >
            <Minus size={14} />
          </button>
          <span className="timeline-scope-label">{scopeMonths} Monate</span>
          <button
            type="button"
            className="secondary"
            aria-label="Zeitraum vergrössern"
            disabled={scopeMonths >= MAX_SCOPE}
            onClick={() => handleScope(SCOPE_STEP)}
          >
            <Plus size={14} />
          </button>
        </div>
      </div>

      {showZielForm && (
        <form
          className="entry-list-detail-panel-member-dropdown entry-list-schedule-popup"
          onSubmit={handleZielFormSubmit}
        >
          <div className="entry-list-schedule-popup-row">
            <input
              type="text"
              className="entry-list-schedule-popup-title"
              placeholder="Ziel..."
              value={zielTitle}
              onChange={(e) => setZielTitle(e.target.value)}
              autoFocus
            />
            <DateInput
              aria-label="Geplant"
              value={zielDate}
              onChange={setZielDate}
            />
            <button
              type="submit"
              className="primary"
              disabled={!zielTitle.trim() || !zielDate}
            >
              OK
            </button>
            <button
              type="button"
              className="secondary"
              onClick={() => setShowZielForm(false)}
            >
              Abbrechen
            </button>
          </div>
        </form>
      )}

      {showProjectForm && (
        <form
          className="entry-list-detail-panel-member-dropdown entry-list-schedule-popup project-new-popup"
          onSubmit={handleProjectFormSubmit}
        >
          <div className="entry-list-schedule-popup-row">
            <input
              type="text"
              className="entry-list-schedule-popup-title"
              placeholder="Projekt..."
              value={projectName}
              onChange={(e) => setProjectName(e.target.value)}
              autoFocus
            />
            <select
              aria-label="Art"
              title="Art"
              value={projectKind}
              onChange={(e) => setProjectKind(e.target.value)}
            >
              {PROJECT_KINDS.map((k) => (
                <option key={k.value} value={k.value}>
                  {k.label}
                </option>
              ))}
            </select>
            <DateInput
              aria-label="Start"
              title="Start"
              value={projectStart}
              onChange={(value) => {
                setProjectStart(value);
                // Keep the span valid: an end before the new start follows it.
                if (value && projectEnd && projectEnd < value) {
                  setProjectEnd(value);
                }
              }}
              required
            />
            <DateInput
              aria-label="Ende"
              title="Ende"
              value={projectEnd}
              min={projectStart}
              onChange={setProjectEnd}
            />
            <label className="ledger-exclude-checkbox">
              <input
                type="checkbox"
                checked={projectExcludeLedger}
                onChange={(e) => setProjectExcludeLedger(e.target.checked)}
              />
              Nicht in Buchhaltung
            </label>
            <button
              type="submit"
              className="primary"
              disabled={!projectName.trim() || !projectStart || !projectEnd}
            >
              OK
            </button>
            <button
              type="button"
              className="secondary"
              onClick={() => setShowProjectForm(false)}
            >
              Abbrechen
            </button>
          </div>
        </form>
      )}

      {loading && <p>Timeline wird geladen...</p>}

      {!loading && items.length === 0 && projectBars.length === 0 && (
        <p className="timeline-empty">
          Noch nichts geplant. Traktanden und ToDos mit Datum sowie Ziele und
          Projekte erscheinen hier.
        </p>
      )}

      <div
        className="timeline-frame"
        ref={stripRef}
        onScroll={handleStripScroll}
      >
        <div className="timeline-strip" style={{ width: stripWidth }}>
          <div
            className="timeline-months"
            ref={monthsRef}
            style={{ height: MONTHS_ROW_H }}
          >
            {months.map((m) => {
              const width = m.dayCount * pxPerDay;
              // The year leads the leftmost visible month and every January,
              // in bold; all other months show just their name.
              const isLeftmost =
                m.startIndex <= leftDay && leftDay < m.startIndex + m.dayCount;
              const showYear = isLeftmost || m.month === 0;
              const fits = (chars) =>
                chars * MONTH_CHAR_PX + MONTH_CHROME_X <= width;
              const yearText =
                showYear && !fits(5 + MONTH_SHORT[m.month].length)
                  ? `’${String(m.year).slice(2)}`
                  : String(m.year);
              const yearChars = showYear ? yearText.length + 1 : 0;
              const name = fits(yearChars + MONTH_NAMES[m.month].length)
                ? MONTH_NAMES[m.month]
                : MONTH_SHORT[m.month];
              return (
                <div
                  key={`${m.year}-${m.month}`}
                  className="timeline-month"
                  style={{ width }}
                >
                  {/* Sticky, so a month cut off at the left edge keeps its
                      name (and year) in view. */}
                  <span className="timeline-month-text">
                    {showYear && (
                      <strong className="timeline-month-year">
                        {yearText}
                      </strong>
                    )}
                    {name}
                  </span>
                </div>
              );
            })}
          </div>

          {/* The body is plain space for the project band and the labels;
              the only thing drawn in it is one divider per month, hanging off
              the strip so it reaches all the way down past the labels. */}
          <div
            className="timeline-body"
            style={{
              height:
                2 * BODY_PAD_Y +
                projectBandHeight +
                LABEL_ZONE_GAP +
                labelZoneHeight,
            }}
          />
          {months.map((m) => (
            <div
              key={`line-${m.year}-${m.month}`}
              className="timeline-month-line"
              style={{ left: m.startIndex * pxPerDay, top: MONTHS_ROW_H }}
            />
          ))}

          {projectBars.map((bar) => (
            // Not a <button> for the same reason as the item labels below.
            <div
              key={bar.project.key}
              role="button"
              tabIndex={0}
              className={`timeline-project timeline-project-color${editingProject?.key === bar.project.key ? " timeline-project-hot" : ""}`}
              style={{
                left: bar.left,
                width: bar.width,
                top:
                  MONTHS_ROW_H +
                  BODY_PAD_Y +
                  TODAY_TAG_H +
                  PROJECT_ROW_GAP +
                  bar.row * (PROJECT_BAR_H + PROJECT_ROW_GAP),
                height: PROJECT_BAR_H,
              }}
              title={`${bar.project.name} · ${projectKindLabel(bar.project.kind)} · ${formatDate(bar.project.start_date)} – ${formatDate(bar.project.end_date)}`}
              onClick={(e) => handleProjectClick(bar, e)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  handleProjectClick(bar, e);
                }
              }}
            >
              {bar.project.name}
            </div>
          ))}

          {items.map((item) => {
            const colorClass = itemColorClass(item);
            const hot = selectedKey === item.key;
            const labelTop =
              MONTHS_ROW_H +
              BODY_PAD_Y +
              projectBandHeight +
              LABEL_ZONE_GAP +
              item.labelOffset;
            const tooltip = [
              item.title,
              item.type === "todo"
                ? todoAssignees(item).map(formatMemberName).join(", ")
                : item.type === "entry"
                  ? "Traktandum"
                  : "Ziel",
              item.type === "todo"
                ? todoTopic(item)
                : item.type === "entry"
                  ? item.entry.topic
                  : null,
              formatDate(item.iso),
            ]
              .filter(Boolean)
              .join(" · ");
            return (
              <div
                key={item.key}
                className={`${isDone(item) ? "timeline-item-done" : ""}${hot ? " timeline-item-hot" : ""}`}
              >
                {/* Deliberately not a <button>: the global button:hover fill
                    would override the label's own look on hover. */}
                <div
                  role="button"
                  tabIndex={0}
                  className="timeline-label"
                  style={{
                    left: item.labelLeft,
                    top: labelTop,
                    width: item.labelWidth,
                  }}
                  title={tooltip}
                  onClick={() => handleItemClick(item)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      handleItemClick(item);
                    }
                  }}
                >
                  <span
                    className={`timeline-label-stripe ${colorClass}`}
                    aria-hidden="true"
                  />
                  {item.text}
                </div>
              </div>
            );
          })}

          <div
            className="timeline-today-line"
            style={{ left: todayX - 1, top: MONTHS_ROW_H }}
          >
            <span className="timeline-today-label">Heute</span>
          </div>
        </div>
      </div>

      {/* Outside the scrolling strip, which would clip it (see the viewport
          coordinates computed in handleItemClick). */}
      {editingZiel && (
        <form
          className="timeline-ziel-popover"
          style={{ left: editingZiel.left, top: editingZiel.top }}
          onSubmit={handleZielSave}
        >
          <input
            type="text"
            value={editingZiel.title}
            onChange={(e) =>
              setEditingZiel((prev) => ({
                ...prev,
                title: e.target.value,
              }))
            }
            autoFocus
          />
          <DateInput
            aria-label="Geplant"
            value={editingZiel.scheduled}
            onChange={(value) =>
              setEditingZiel((prev) => ({
                ...prev,
                scheduled: value,
              }))
            }
          />
          <div className="timeline-ziel-popover-actions">
            <button
              type="submit"
              className="primary"
              disabled={!editingZiel.title.trim() || !editingZiel.scheduled}
            >
              Speichern
            </button>
            <button
              type="button"
              className="secondary"
              onClick={() => setEditingZiel(null)}
            >
              Abbrechen
            </button>
            <button
              type="button"
              className="secondary"
              onClick={handleZielDelete}
              title="Ziel löschen"
            >
              <Trash size={14} />
            </button>
          </div>
        </form>
      )}

      {editingProject && (
        <form
          className="timeline-ziel-popover"
          style={{ left: editingProject.left, top: editingProject.top }}
          onSubmit={handleProjectSave}
        >
          {editingProject.source === "booking" && (
            <span className="timeline-project-kind">
              {projectKindLabel(editingProject.kind)} · auch in Booking
            </span>
          )}
          {editingProject.source === "timeline" &&
            editingProject.kind !== "sonstige" && (
              <span className="timeline-project-kind">
                {projectKindLabel(editingProject.kind)}
              </span>
            )}
          <input
            type="text"
            value={editingProject.name}
            onChange={(e) =>
              setEditingProject((prev) => ({ ...prev, name: e.target.value }))
            }
            autoFocus
          />
          <DateInput
            aria-label="Start"
            title="Start"
            value={editingProject.start_date}
            onChange={(value) =>
              setEditingProject((prev) => ({
                ...prev,
                start_date: value,
                end_date:
                  value && prev.end_date < value ? value : prev.end_date,
              }))
            }
          />
          <DateInput
            aria-label="Ende"
            title="Ende"
            value={editingProject.end_date}
            min={editingProject.start_date}
            onChange={(value) =>
              setEditingProject((prev) => ({
                ...prev,
                end_date: value,
              }))
            }
          />
          <label className="ledger-exclude-checkbox">
            <input
              type="checkbox"
              checked={editingProject.exclude_from_ledger}
              onChange={(e) =>
                setEditingProject((prev) => ({
                  ...prev,
                  exclude_from_ledger: e.target.checked,
                }))
              }
            />
            Nicht in Buchhaltung
          </label>
          <div className="timeline-ziel-popover-actions">
            <button
              type="submit"
              className="primary"
              disabled={
                !editingProject.name.trim() ||
                !editingProject.start_date ||
                !editingProject.end_date
              }
            >
              Speichern
            </button>
            <button
              type="button"
              className="secondary"
              onClick={() => setEditingProject(null)}
            >
              Abbrechen
            </button>
            <button
              type="button"
              className="secondary timeline-project-delete"
              onClick={() => setConfirmProjectDelete(true)}
              title="Projekt löschen"
              aria-label="Projekt löschen"
            >
              <Trash size={14} />
            </button>
          </div>
        </form>
      )}

      {editingProject && confirmProjectDelete && (
        <ConfirmDialog
          title="Projekt löschen?"
          message={`Bist du sicher, dass du «${editingProject.name}»${projectShowCount === 0 ? "" : projectShowCount === 1 ? " mit einer Show" : ` mit allen ${projectShowCount} Shows`} löschen möchtest?${editingProject.source === "booking" ? " Es wird auch in Booking gelöscht." : ""} Buchungen in Finanzen bleiben erhalten. Das kann nicht rückgängig gemacht werden.`}
          busy={deletingProject}
          onConfirm={handleProjectDelete}
          onCancel={cancelProjectDelete}
        />
      )}

      {!loading && !crossWorkspace && (
        <div className="timeline-table-section">
          <h3 className="timeline-table-title">Übersicht</h3>
          {upcomingItems.length === 0 ? (
            <p className="timeline-empty">Nichts Anstehendes geplant.</p>
          ) : (
            renderTable(upcomingItems)
          )}

          {pastItems.length > 0 && (
            <>
              <div
                className="timeline-table-title timeline-table-title-past"
                onClick={() => setShowPast(!showPast)}
              >
                <h3>Vergangen ({pastItems.length})</h3>
                {showPast ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
              </div>
              {showPast && renderTable(pastItems)}
            </>
          )}
        </div>
      )}
    </div>
  );
}

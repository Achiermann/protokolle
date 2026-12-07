"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import toast from "react-hot-toast";
import { Plus, Trash } from "lucide-react";
import { useFinanceStore } from "../../stores/useFinanceStore";
import EditableField from "../booking/EditableField";
import ConfirmDialog from "../ConfirmDialog";
import { formatDate } from "../booking/bookingFormat";
import "../../../styles/entry-list.css";
import "../../../styles/booking/booking.css";
import "../../../styles/finanzen/projektbuchhaltung.css";

// Finanzen › Projektbuchhaltung: a simple single-entry ledger (Einnahmen-/
// Ausgabenjournal) per project, plus an Übersicht across all projects.
//
// Every Buchung has a date, a Buchungstext, Zahler / Empfänger, Kategorie,
// its amount as Einnahme or Ausgabe, when it was effectively paid ("Bezahlt
// am"; empty = still open), a Beleg-Nr. (numbered per project, so each
// receipt can be found again) and a Notiz. The Saldo runs from the
// project's Anfangsbestand; the foot sums Einnahmen and Ausgaben, the
// Ergebnis (Einnahmen − Ausgaben) and the Kontostand.

const OVERVIEW = "overview";

// Second tab row (as Förderbereiche's Projekte row): the whole journal, or
// only its Einnahmen / Ausgaben — in a project and across all of them.
const MODES = [
  { key: "all", label: "Projektbuchhaltung" },
  { key: "in", label: "Einnahmen" },
  { key: "out", label: "Ausgaben" },
  { key: "open", label: "Offen" },
];

// Where a project comes from: Booking and Timeline projects show up here by
// themselves (unless marked "Nicht in Buchhaltung", migration 0053); their
// name and deletion belong to that app. null = made in Finanzen.
const sourceLabel = (project) =>
  project.booking_project_id
    ? "Booking"
    : project.timeline_project_id
      ? "Timeline"
      : null;

// Offered while typing; whatever the workspace has used joins the list.
const DEFAULT_CATEGORIES = [
  "Gagen",
  "Förderbeiträge",
  "Ticketing",
  "Merch",
  "Eigenmittel",
  "Honorare",
  "Reise",
  "Unterkunft",
  "Verpflegung",
  "Technik / Miete",
  "Produktion",
  "Promotion",
  "Gebühren",
  "Diverses",
];

const todayIso = () => {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

const money = new Intl.NumberFormat("de-CH", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const formatMoney = (n) => money.format(Number(n) || 0);

// Display currencies (migration 0056). Amounts are stored in CHF; a project
// shows them converted at the day's rate and converts typed-in ones back.
const CURRENCIES = ["CHF", "EUR", "GBP", "USD"];

// "1'234.50", "1’234,5", "CHF 80", "€ 80" → 1234.5 / 80; "" → null;
// junk → NaN.
const parseAmount = (text) => {
  if (text === null || text === undefined) return null;
  const clean = String(text)
    .replace(/chf|eur|gbp|usd|[€£$]/gi, "")
    .replace(/['’\s]/g, "")
    .replace(",", ".");
  if (clean === "") return null;
  return Number(clean);
};

const signed = (entry) =>
  entry.direction === "in" ? Number(entry.amount) : -Number(entry.amount);

// Journal order: by date, then Beleg-Nr. (numerically where possible),
// then when the Buchung was entered.
const compareEntries = (a, b) =>
  a.entry_date.localeCompare(b.entry_date) ||
  String(a.receipt_no ?? "").localeCompare(String(b.receipt_no ?? ""), "de", {
    numeric: true,
  }) ||
  a.created_at.localeCompare(b.created_at);

// Soll / Ist: everything booked vs. what was effectively paid ("Bezahlt
// am" set). Open = booked but not yet paid (offene Posten).
const totalsOf = (entries) => {
  let income = 0;
  let expense = 0;
  let paidIncome = 0;
  let paidExpense = 0;
  for (const e of entries) {
    const amount = Number(e.amount);
    if (e.direction === "in") {
      income += amount;
      if (e.paid_on) paidIncome += amount;
    } else {
      expense += amount;
      if (e.paid_on) paidExpense += amount;
    }
  }
  return {
    income,
    expense,
    result: income - expense,
    paidResult: paidIncome - paidExpense,
    openIncome: income - paidIncome,
    openExpense: expense - paidExpense,
  };
};

const uniqueSorted = (values) =>
  [...new Set(values.filter(Boolean))].sort((a, b) => a.localeCompare(b, "de"));

export default function Projektbuchhaltung() {
  // *** VARIABLES ***
  const projects = useFinanceStore((s) => s.projects);
  const entries = useFinanceStore((s) => s.entries);
  const loaded = useFinanceStore((s) => s.loaded);
  const loading = useFinanceStore((s) => s.loading);
  const ensureFinance = useFinanceStore((s) => s.ensureFinance);
  const createProject = useFinanceStore((s) => s.createProject);

  const [selected, setSelected] = useState(OVERVIEW);
  const [mode, setMode] = useState("all");
  const [creating, setCreating] = useState(false);

  const project = projects.find((p) => p.id === selected) || null;
  const view = project ? project.id : OVERVIEW;

  // The column header sticks under the sticky toolbar (as in Venues).
  const toolbarRef = useRef(null);
  const [toolbarHeight, setToolbarHeight] = useState(0);

  // *** FUNCTIONS/HANDLERS ***
  useEffect(() => {
    ensureFinance();
  }, [ensureFinance]);

  useEffect(() => {
    const el = toolbarRef.current;
    if (!el) return undefined;
    const measure = () => setToolbarHeight(el.offsetHeight);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // "Neues Projekt", "Neues Projekt 2", … — renamed afterwards in its head.
  const handleNewProject = async () => {
    const names = new Set(projects.map((p) => p.name));
    let name = "Neues Projekt";
    for (let n = 2; names.has(name); n += 1) name = `Neues Projekt ${n}`;
    setCreating(true);
    try {
      const item = await createProject(name);
      setSelected(item.id);
    } catch (error) {
      toast.error(error.message);
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="entry-list booking ledger">
      <div className="entry-list-toolbar booking-toolbar" ref={toolbarRef}>
        <div className="entry-list-header">
          <h2 className="section-title">Projektbuchhaltung</h2>
        </div>

        {/* Same two-row rider as Förderbereiche: first row the projects,
            second row the whole journal or only Einnahmen / Ausgaben. */}
        <div className="booking-tabs" role="tablist" aria-label="Projekte">
          <button
            type="button"
            role="tab"
            aria-selected={view === OVERVIEW}
            className={`booking-tab booking-tab-even ${view === OVERVIEW ? "active" : ""}`}
            onClick={() => setSelected(OVERVIEW)}
          >
            Übersicht
          </button>
          {projects.map((p) => (
            <button
              key={p.id}
              type="button"
              role="tab"
              aria-selected={view === p.id}
              className={`booking-tab booking-tab-even ${view === p.id ? "active" : ""}`}
              onClick={() => setSelected(p.id)}
            >
              {p.name}
            </button>
          ))}
          <button
            type="button"
            className="booking-tab booking-add-button"
            onClick={handleNewProject}
            disabled={creating}
          >
            <Plus size={14} />
            Neues Projekt
          </button>
        </div>

        <div
          className="booking-tabs booking-show-tabs"
          role="tablist"
          aria-label="Ansicht"
        >
          {MODES.map((m) => (
            <button
              key={m.key}
              type="button"
              role="tab"
              aria-selected={mode === m.key}
              className={`booking-tab booking-tab-even ${mode === m.key ? "active" : ""}`}
              onClick={() => setMode(m.key)}
            >
              {m.label}
            </button>
          ))}
        </div>
      </div>

      {loading && !loaded && <p>Buchhaltung wird geladen...</p>}

      {loaded && !project && (
        <Overview
          projects={projects}
          entries={entries}
          mode={mode}
          onOpenProject={setSelected}
          headTop={toolbarHeight}
        />
      )}

      {loaded && project && (
        <ProjectLedger
          key={project.id}
          project={project}
          entries={entries}
          mode={mode}
          headTop={toolbarHeight}
          onDeleted={() => setSelected(OVERVIEW)}
        />
      )}
    </div>
  );
}

// *** ÜBERSICHT ***
// Every project with its totals, then Einnahmen / Ausgaben per Kategorie
// across all projects.
function Overview({ projects, entries, mode, onOpenProject, headTop }) {
  const rows = useMemo(
    () =>
      projects.map((p) => {
        const own = entries.filter((e) => e.project_id === p.id);
        const totals = totalsOf(own);
        const opening = Number(p.opening_balance);
        const last = own.reduce(
          (max, e) => (e.entry_date > max ? e.entry_date : max),
          "",
        );
        return {
          project: p,
          count: own.length,
          last,
          ...totals,
          effective: opening + totals.paidResult,
          expected: opening + totals.result,
        };
      }),
    [projects, entries],
  );

  const grand = useMemo(() => {
    const totals = totalsOf(entries);
    const opening = projects.reduce(
      (sum, p) => sum + Number(p.opening_balance),
      0,
    );
    return {
      ...totals,
      effective: opening + totals.paidResult,
      expected: opening + totals.result,
    };
  }, [projects, entries]);

  // Offene Auslagen: Ausgaben someone paid privately and has not yet got
  // back (no "Bezahlt am"), summed per person — what the band owes whom.
  const owed = useMemo(() => {
    const map = new Map();
    for (const e of entries) {
      if (e.direction !== "out" || e.paid_on || !e.advanced_by) continue;
      const row = map.get(e.advanced_by) || { count: 0, amount: 0 };
      row.count += 1;
      row.amount += Number(e.amount);
      map.set(e.advanced_by, row);
    }
    return [...map.entries()]
      .map(([person, t]) => ({ person, ...t }))
      .sort((a, b) => a.person.localeCompare(b.person, "de"));
  }, [entries]);

  const categories = useMemo(() => {
    const map = new Map();
    for (const e of entries) {
      const key = e.category || "";
      const row = map.get(key) || { income: 0, expense: 0 };
      if (e.direction === "in") row.income += Number(e.amount);
      else row.expense += Number(e.amount);
      map.set(key, row);
    }
    return [...map.entries()]
      .map(([category, t]) => ({ category, ...t }))
      .sort((a, b) =>
        !a.category
          ? 1
          : !b.category
            ? -1
            : a.category.localeCompare(b.category, "de"),
      );
  }, [entries]);

  if (projects.length === 0) {
    return (
      <div className="entry-list-empty">
        <p>Noch keine Projekte. Mit „+ Neues Projekt“ anlegen.</p>
      </div>
    );
  }

  if (mode !== "all") {
    return (
      <SideList
        projects={projects}
        entries={entries}
        side={mode}
        onOpenProject={onOpenProject}
        headTop={headTop}
      />
    );
  }

  const money = (n, cls = "") => (
    <td className={`ledger-num ${cls} ${n < 0 ? "ledger-negative" : ""}`}>
      {formatMoney(n)}
    </td>
  );

  return (
    <>
      <div
        className="booking-venues-scroll booking-venues-sticky"
        style={{ "--venues-head-top": `${headTop}px` }}
      >
        <table className="entry-list-table booking-venues-table ledger-table">
          <thead>
            <tr>
              <th>Projekt</th>
              <th>Herkunft</th>
              <th className="ledger-num">Buchungen</th>
              <th>Letzte Buchung</th>
              <th className="ledger-num">Einnahmen</th>
              <th className="ledger-num">Ausgaben</th>
              <th className="ledger-num">Ergebnis</th>
              <th className="ledger-num">Kontostand Ist</th>
              <th
                className="ledger-num"
                title="Offene Einnahmen − offene Ausgaben"
              >
                Offen
              </th>
              <th className="ledger-num">Kontostand erwartet</th>
              <th aria-hidden="true" />
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr
                key={r.project.id}
                className="entry-list-table-row ledger-row-link"
                onClick={() => onOpenProject(r.project.id)}
              >
                <td className="booking-venue-name">{r.project.name}</td>
                <td>{sourceLabel(r.project) || "Finanzen"}</td>
                <td className="ledger-num">{r.count}</td>
                <td className="ledger-date">
                  {r.last ? formatDate(r.last) : "—"}
                </td>
                {money(r.income)}
                {money(r.expense)}
                {money(r.result)}
                {money(r.effective, "ledger-strong")}
                {money(r.openIncome - r.openExpense)}
                {money(r.expected)}
                <td />
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="ledger-foot-total">
              <td colSpan={4}>Total alle Projekte</td>
              {money(grand.income)}
              {money(grand.expense)}
              {money(grand.result)}
              {money(grand.effective)}
              {money(grand.openIncome - grand.openExpense)}
              {money(grand.expected)}
              <td />
            </tr>
          </tfoot>
        </table>
      </div>

      {owed.length > 0 && (
        <>
          <h3 className="ledger-subtitle">Offene Auslagen</h3>
          <div className="booking-venues-scroll">
            <table className="entry-list-table booking-venues-table ledger-table">
              <thead>
                <tr>
                  <th>Ausgelegt von</th>
                  <th className="ledger-num">Buchungen</th>
                  <th className="ledger-num">Zurückzuzahlen</th>
                  <th aria-hidden="true" />
                </tr>
              </thead>
              <tbody>
                {owed.map((o) => (
                  <tr key={o.person} className="entry-list-table-row">
                    <td className="booking-venue-name">{o.person}</td>
                    <td className="ledger-num">{o.count}</td>
                    <td className="ledger-num">{formatMoney(o.amount)}</td>
                    <td />
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="ledger-foot-total">
                  <td colSpan={2}>Total</td>
                  <td className="ledger-num">
                    CHF{" "}
                    {formatMoney(owed.reduce((sum, o) => sum + o.amount, 0))}
                  </td>
                  <td />
                </tr>
              </tfoot>
            </table>
          </div>
        </>
      )}

      {categories.length > 0 && (
        <>
          <h3 className="ledger-subtitle">Nach Kategorie</h3>
          <div className="booking-venues-scroll">
            <table className="entry-list-table booking-venues-table ledger-table">
              <thead>
                <tr>
                  <th>Kategorie</th>
                  <th className="ledger-num">Einnahmen</th>
                  <th className="ledger-num">Ausgaben</th>
                  <th className="ledger-num">Saldo</th>
                  <th aria-hidden="true" />
                </tr>
              </thead>
              <tbody>
                {categories.map((c) => (
                  <tr key={c.category} className="entry-list-table-row">
                    <td>{c.category || "Ohne Kategorie"}</td>
                    <td className="ledger-num">{formatMoney(c.income)}</td>
                    <td className="ledger-num">{formatMoney(c.expense)}</td>
                    <td className="ledger-num">
                      {formatMoney(c.income - c.expense)}
                    </td>
                    <td />
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </>
  );
}

// Übersicht › Einnahmen / Ausgaben / Offen: every Buchung of that side (or
// every one not yet paid) across all projects, newest first; a click opens
// its project.
function SideList({ projects, entries, side, onOpenProject, headTop }) {
  const projectById = useMemo(
    () => new Map(projects.map((p) => [p.id, p])),
    [projects],
  );
  const isOpen = side === "open";
  // Ausgaben and Offen: who paid it privately (Auslage).
  const showAdvanced = side !== "in";
  const rows = useMemo(
    () =>
      entries
        .filter(
          (e) =>
            projectById.has(e.project_id) &&
            (isOpen ? !e.paid_on : e.direction === side),
        )
        .sort((a, b) => compareEntries(b, a)),
    [entries, side, isOpen, projectById],
  );
  const totals = totalsOf(rows);
  const label =
    side === "in"
      ? "Einnahmen"
      : side === "out"
        ? "Ausgaben"
        : "offenen Posten";

  if (rows.length === 0) {
    return (
      <div className="entry-list-empty">
        <p>Keine {label}.</p>
      </div>
    );
  }

  return (
    <div
      className="booking-venues-scroll booking-venues-sticky"
      style={{ "--venues-head-top": `${headTop}px` }}
    >
      <table className="entry-list-table booking-venues-table ledger-table">
        <thead>
          <tr>
            <th>Datum</th>
            <th>Projekt</th>
            <th>Buchungstext</th>
            <th>
              {side === "in"
                ? "Zahler"
                : side === "out"
                  ? "Empfänger"
                  : "Zahler / Empfänger"}
            </th>
            <th>Kategorie</th>
            {isOpen ? (
              <>
                <th className="ledger-num">Einnahme</th>
                <th className="ledger-num">Ausgabe</th>
                <th>Ausgelegt von</th>
              </>
            ) : (
              <>
                <th className="ledger-num">Betrag</th>
                {showAdvanced && <th>Ausgelegt von</th>}
                <th>Bezahlt am</th>
              </>
            )}
            <th>Beleg</th>
            <th aria-hidden="true" />
          </tr>
        </thead>
        <tbody>
          {rows.map((e) => (
            <tr
              key={e.id}
              className="entry-list-table-row ledger-row-link"
              onClick={() => onOpenProject(e.project_id)}
            >
              <td className="ledger-date">{formatDate(e.entry_date)}</td>
              <td className="booking-venue-name">
                {projectById.get(e.project_id).name}
              </td>
              <td>{e.description || "—"}</td>
              <td>{e.counterparty || "—"}</td>
              <td>{e.category || "—"}</td>
              {isOpen ? (
                <>
                  <td className="ledger-num">
                    {e.direction === "in" ? formatMoney(e.amount) : ""}
                  </td>
                  <td className="ledger-num">
                    {e.direction === "out" ? formatMoney(e.amount) : ""}
                  </td>
                  <td>{(e.direction === "out" && e.advanced_by) || ""}</td>
                </>
              ) : (
                <>
                  <td className="ledger-num">{formatMoney(e.amount)}</td>
                  {showAdvanced && <td>{e.advanced_by || ""}</td>}
                  <td className="ledger-date">
                    {e.paid_on ? formatDate(e.paid_on) : "offen"}
                  </td>
                </>
              )}
              <td>{e.receipt_no || "—"}</td>
              <td />
            </tr>
          ))}
        </tbody>
        <tfoot>
          {isOpen ? (
            <>
              <tr className="ledger-foot-total">
                <td colSpan={5}>Total offen alle Projekte</td>
                <td className="ledger-num">{formatMoney(totals.income)}</td>
                <td className="ledger-num">{formatMoney(totals.expense)}</td>
                <td colSpan={3} />
              </tr>
              <tr className="ledger-foot ledger-foot-balance">
                <td colSpan={6}>Saldo offene Posten</td>
                <td
                  className={`ledger-num ${totals.result < 0 ? "ledger-negative" : ""}`}
                >
                  CHF {formatMoney(totals.result)}
                </td>
                <td colSpan={3} />
              </tr>
            </>
          ) : (
            <>
              <tr className="ledger-foot-total">
                <td colSpan={5}>Total {label} alle Projekte</td>
                <td className="ledger-num">
                  CHF{" "}
                  {formatMoney(side === "in" ? totals.income : totals.expense)}
                </td>
                <td colSpan={showAdvanced ? 4 : 3} />
              </tr>
              <tr className="ledger-foot">
                <td colSpan={5}>davon offen</td>
                <td className="ledger-num">
                  {formatMoney(
                    side === "in" ? totals.openIncome : totals.openExpense,
                  )}
                </td>
                <td colSpan={showAdvanced ? 4 : 3} />
              </tr>
            </>
          )}
        </tfoot>
      </table>
    </div>
  );
}

// *** PROJEKT ***
// Spreadsheet-style journal: every cell is an input filling the whole cell.
// Tab / Shift+Tab move along the row, Enter moves down, Escape reverts.
// A cell saves when it is left. The last row is always empty: type into it
// and the Buchung is created once focus leaves the row (or on Enter).

// Column keys, in order; data-col on the inputs (Enter → same column below).
const COLS = [
  "date",
  "description",
  "counterparty",
  "category",
  "in",
  "out",
  "advanced_by",
  "paid_on",
  "receipt_no",
  "note",
];
const NEW_ROW = "new";
const EMPTY_DRAFT = {};

// "7.12.", "07.12.26", "7.12.2026", "2026-12-07", "heute" / "h" → ISO;
// "" → null; anything else → undefined (invalid).
const parseDate = (text) => {
  const t = (text || "").trim();
  if (!t) return null;
  if (/^(h|heute)$/i.test(t)) return todayIso();
  let y;
  let m;
  let d;
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(t);
  const de = /^(\d{1,2})[./](\d{1,2})\.?(?:[./]?(\d{2}|\d{4}))?$/.exec(t);
  if (iso) [, y, m, d] = iso.map(Number);
  else if (de) {
    d = Number(de[1]);
    m = Number(de[2]);
    y = de[3]
      ? Number(de[3].length === 2 ? `20${de[3]}` : de[3])
      : new Date().getFullYear();
  } else return undefined;
  const date = new Date(y, m - 1, d);
  if (
    date.getFullYear() !== y ||
    date.getMonth() !== m - 1 ||
    date.getDate() !== d
  )
    return undefined;
  const pad = (n) => String(n).padStart(2, "0");
  return `${y}-${pad(m)}-${pad(d)}`;
};

// One cell: shows `display` while idle, the editable `value` while focused.
function Cell({
  value,
  display,
  onCommit,
  row,
  col,
  label,
  list,
  placeholder,
  numeric = false,
}) {
  const [draft, setDraft] = useState(null); // null = not being edited
  const draftRef = useRef(null);
  const skipRef = useRef(false);
  const raw = value ?? "";

  const setBoth = (next) => {
    draftRef.current = next;
    setDraft(next);
  };

  const handleKeyDown = (e) => {
    if (e.key === "Escape") {
      e.preventDefault();
      skipRef.current = true;
      e.currentTarget.blur();
    } else if (e.key === "Enter") {
      e.preventDefault();
      const table = e.currentTarget.closest("table");
      const input = e.currentTarget;
      const nextRow = row === NEW_ROW ? NEW_ROW : row + 1;
      input.blur();
      // The row below, else the empty row (from the last Buchung) — or, in
      // the empty row, its first cell again for the next Buchung.
      const below =
        row === NEW_ROW
          ? table?.querySelector(`input[data-row="${NEW_ROW}"][data-col="0"]`)
          : table?.querySelector(
              `input[data-row="${nextRow}"][data-col="${col}"]`,
            ) ||
            table?.querySelector(
              `input[data-row="${NEW_ROW}"][data-col="${col}"]`,
            );
      below?.focus();
    }
  };

  return (
    <input
      className={`ledger-cell ${numeric ? "ledger-cell-num" : ""}`}
      value={draft ?? display ?? raw}
      data-row={row}
      data-col={col}
      aria-label={label}
      list={list}
      placeholder={placeholder}
      autoComplete="off"
      onFocus={(e) => {
        setBoth(String(raw));
        const el = e.currentTarget;
        // Select all once the raw value is in, like a spreadsheet.
        requestAnimationFrame(() => {
          if (document.activeElement === el) el.select();
        });
      }}
      onChange={(e) => setBoth(e.target.value)}
      onKeyDown={handleKeyDown}
      onBlur={() => {
        const next = draftRef.current;
        setBoth(null);
        if (skipRef.current) {
          skipRef.current = false;
          return;
        }
        if (next !== null && next.trim() !== String(raw).trim()) {
          onCommit(next.trim());
        }
      }}
    />
  );
}

// mode "in" / "out": only that side's Buchungen and amount column — no
// Saldo, no Anfangsbestand; the empty row books on that side.
function ProjectLedger({ project, entries, mode, headTop, onDeleted }) {
  const updateProject = useFinanceStore((s) => s.updateProject);
  const deleteProject = useFinanceStore((s) => s.deleteProject);
  const createEntry = useFinanceStore((s) => s.createEntry);
  const updateEntry = useFinanceStore((s) => s.updateEntry);
  const deleteEntry = useFinanceStore((s) => s.deleteEntry);
  const rates = useFinanceStore((s) => s.rates);
  const ensureRates = useFinanceStore((s) => s.ensureRates);

  // Währung: until the rate has arrived (or if it cannot be had) the ledger
  // stays in CHF, so nothing is ever shown or saved at a wrong rate.
  const wanted = project.currency || "CHF";
  const rate = wanted === "CHF" ? 1 : rates?.[wanted] || null;
  const currency = rate ? wanted : "CHF";
  const factor = rate || 1;
  const toView = (chf) => Number(chf) * factor;
  const toChf = (value) => Math.round((value / factor) * 100) / 100;

  useEffect(() => {
    if (wanted === "CHF") return;
    ensureRates().catch((error) => toast.error(error.message));
  }, [wanted, ensureRates]);

  // "Projekt löschen" asks first (ConfirmDialog); a Buchung goes at once.
  const [confirmProjectDelete, setConfirmProjectDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const cancelDelete = useCallback(() => setConfirmProjectDelete(false), []);

  // The empty row's typed-in values, by column key. The ref is read when the
  // row loses focus (the cell's own blur has just written it).
  const [newDraft, setNewDraft] = useState(EMPTY_DRAFT);
  const newDraftRef = useRef(EMPTY_DRAFT);
  const setDraftField = (key, value) => {
    newDraftRef.current = { ...newDraftRef.current, [key]: value };
    setNewDraft(newDraftRef.current);
  };
  const resetDraft = (next = EMPTY_DRAFT) => {
    newDraftRef.current = next;
    setNewDraft(next);
  };

  const own = useMemo(
    () =>
      entries.filter((e) => e.project_id === project.id).sort(compareEntries),
    [entries, project.id],
  );
  const source = sourceLabel(project);
  const opening = Number(project.opening_balance);
  const totals = totalsOf(own);
  // Ist: only what was effectively paid. Soll: everything booked.
  const effective = opening + totals.paidResult;
  const expected = opening + totals.result;
  const listId = `ledger-${project.id}`;
  const showIn = mode !== "out";
  const showOut = mode !== "in";
  const isAll = mode === "all";
  const isSide = mode === "in" || mode === "out";
  // "Ausgelegt von": only Ausgaben can be paid out of someone's pocket.
  const showAdvanced = mode !== "in";
  // Foot cells after the amount column(s) of the Einnahmen / Ausgaben /
  // Offen tabs: (Ausgelegt von,) Bezahlt am, Beleg, Notiz, delete.
  const footRest = showAdvanced ? 5 : 4;
  const visible = (entry) =>
    isAll || (mode === "open" ? !entry.paid_on : entry.direction === mode);

  // Suggestions come from every project of the workspace.
  const suggestions = useMemo(
    () => ({
      category: uniqueSorted([
        ...DEFAULT_CATEGORIES,
        ...entries.map((e) => e.category),
      ]),
      counterparty: uniqueSorted(entries.map((e) => e.counterparty)),
      // Usually a band member; offered from everyone named so far.
      advanced_by: uniqueSorted([
        ...entries.map((e) => e.advanced_by),
        ...entries.map((e) => e.counterparty),
      ]),
    }),
    [entries],
  );

  // Both running Saldi after each Buchung: effektiv moves only with paid
  // Buchungen, erwartet with every one.
  const runningRows = useMemo(() => {
    let paid = opening;
    let all = opening;
    return own.map((entry) => {
      all += signed(entry);
      if (entry.paid_on) paid += signed(entry);
      return { entry, effective: paid, expected: all };
    });
  }, [own, opening]);

  const nextReceiptNo = () =>
    String(
      own.reduce((max, e) => {
        const n = parseInt(e.receipt_no, 10);
        return Number.isFinite(n) && n > max ? n : max;
      }, 0) + 1,
    );

  const save = async (fn) => {
    try {
      await fn();
    } catch (error) {
      toast.error(error.message);
    }
  };

  const saveEntry = (id, updates) => save(() => updateEntry(id, updates));

  // Einnahme / Ausgabe: a value puts the Buchung on that side, a negative
  // one on the other side. → { direction, amount } | null (cleared) |
  // undefined (invalid, already reported).
  const amountUpdate = (side, text) => {
    const value = parseAmount(text);
    if (value === null) return null;
    if (!Number.isFinite(value)) {
      toast.error("Ungültiger Betrag");
      return undefined;
    }
    const direction = value < 0 ? (side === "in" ? "out" : "in") : side;
    return { direction, amount: toChf(Math.abs(value)) };
  };

  const saveAmount = (entry, side, text) => {
    const update = amountUpdate(side, text);
    if (update === undefined) return undefined;
    if (update === null) {
      // Clearing the other side's empty cell changes nothing.
      if (entry.direction === side) return saveEntry(entry.id, { amount: 0 });
      return undefined;
    }
    return saveEntry(entry.id, update);
  };

  const saveDate = (entry, text) => {
    const iso = parseDate(text);
    if (!iso) {
      toast.error("Ungültiges Datum (z.B. 7.12.26)");
      return undefined;
    }
    return saveEntry(entry.id, { entry_date: iso });
  };

  // Bezahlt am: empty = still open.
  const savePaidOn = (entry, text) => {
    const iso = parseDate(text);
    if (iso === undefined) {
      toast.error("Ungültiges Zahlungsdatum (z.B. 7.12.26 oder heute)");
      return undefined;
    }
    return saveEntry(entry.id, { paid_on: iso });
  };

  const saveOpening = (text) => {
    const value = parseAmount(text);
    if (value !== null && !Number.isFinite(value)) {
      toast.error("Ungültiger Betrag");
      return undefined;
    }
    return save(() =>
      updateProject(project.id, {
        opening_balance: value === null ? 0 : toChf(value),
      }),
    );
  };

  // The empty row became a Buchung: focus left the row (or Enter). Without
  // a date it is booked today; without a Beleg-Nr. it gets the next one.
  const commitNewRow = async () => {
    const draft = newDraftRef.current;
    const filled = Object.values(draft).some((v) => v && String(v).trim());
    if (!filled) return;

    const entry_date = draft.date ? parseDate(draft.date) : todayIso();
    if (!entry_date) {
      toast.error("Ungültiges Datum (z.B. 7.12.26)");
      return;
    }
    const fields = {
      project_id: project.id,
      entry_date,
      receipt_no: draft.receipt_no || nextReceiptNo(),
    };
    for (const key of ["description", "counterparty", "category"])
      if (draft[key]) fields[key] = draft[key];
    if (draft.advanced_by) fields.advanced_by = draft.advanced_by;
    if (draft.paid_on) {
      const paid_on = parseDate(draft.paid_on);
      if (!paid_on) {
        toast.error("Ungültiges Zahlungsdatum (z.B. 7.12.26 oder heute)");
        return;
      }
      fields.paid_on = paid_on;
    }
    // Einnahme wins if both were typed in (unusual).
    for (const side of ["out", "in"]) {
      if (!draft[side]) continue;
      const update = amountUpdate(side, draft[side]);
      if (update === undefined) return;
      if (update) Object.assign(fields, update);
    }
    if (draft.note) fields.note = draft.note;
    // Einnahmen / Ausgaben tab: a row without amount still lands there.
    if (isSide && !fields.direction) fields.direction = mode;

    // Cleared first, so typing on in the empty row starts the next Buchung.
    resetDraft();
    try {
      await createEntry(fields);
    } catch (error) {
      toast.error(error.message);
      resetDraft(draft);
    }
  };

  const handleNewRowBlur = (e) => {
    if (e.currentTarget.contains(e.relatedTarget)) return;
    commitNewRow();
  };

  const confirmDelete = async () => {
    setDeleting(true);
    try {
      await deleteProject(project.id);
      setConfirmProjectDelete(false);
      onDeleted();
    } catch (error) {
      toast.error(error.message);
    } finally {
      setDeleting(false);
    }
  };

  // Trash at the row end: deletes right away, no question asked.
  const handleDeleteEntry = (id) => save(() => deleteEntry(id));

  // Foot cells: an amount, or a row whose value sits under Saldo Ist
  // (eff) or Saldo erwartet (exp).
  // Takes CHF; shows it in the project's currency.
  const footMoney = (n, withCode = false) => (
    <td className={`ledger-num ${n < 0 ? "ledger-negative" : ""}`}>
      {withCode ? `${currency} ` : ""}
      {formatMoney(toView(n))}
    </td>
  );
  const footRow = (label, { eff, exp }, cls = "", withCode = false) => (
    <tr className={`ledger-foot ${cls}`}>
      <td colSpan={8}>{label}</td>
      {eff === undefined ? <td /> : footMoney(eff, withCode)}
      {exp === undefined ? <td /> : footMoney(exp, withCode)}
      <td colSpan={3} />
    </tr>
  );

  // Text cell of a Buchung.
  const textCell = (entry, row, key, label) => (
    <Cell
      row={row}
      col={COLS.indexOf(key)}
      value={entry[key]}
      label={label}
      list={suggestions[key] ? `${listId}-${key}` : undefined}
      onCommit={(value) => saveEntry(entry.id, { [key]: value || null })}
    />
  );

  // Cell of the empty row.
  const newCell = (key, label, extra = {}) => (
    <Cell
      row={NEW_ROW}
      col={COLS.indexOf(key)}
      value={newDraft[key] ?? ""}
      label={`Neue Buchung: ${label}`}
      list={suggestions[key] ? `${listId}-${key}` : undefined}
      onCommit={(value) => setDraftField(key, value)}
      {...extra}
    />
  );

  return (
    <>
      <div className="ledger-head">
        <h3 className="ledger-project-name">
          {source ? (
            project.name
          ) : (
            <EditableField
              value={project.name}
              label="Projektname"
              onSave={(name) =>
                name
                  ? save(() => updateProject(project.id, { name }))
                  : toast.error("Name darf nicht leer sein")
              }
            />
          )}
        </h3>
        {source && (
          <span
            className="ledger-source"
            title={`Name und Löschen in ${source}`}
          >
            aus {source}
          </span>
        )}
        <div className="booking-venues-buttons">
          <select
            className="ledger-currency"
            value={wanted}
            aria-label="Währung"
            title="Währung der Anzeige (gespeichert wird in CHF)"
            onChange={(e) =>
              save(() =>
                updateProject(project.id, { currency: e.target.value }),
              )
            }
          >
            {CURRENCIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          {!source && (
            <button
              type="button"
              className="secondary booking-add-button"
              onClick={() => setConfirmProjectDelete(true)}
            >
              <Trash size={14} strokeWidth={1.5} />
              Projekt löschen
            </button>
          )}
        </div>
      </div>

      {Object.entries(suggestions).map(([key, values]) => (
        <datalist key={key} id={`${listId}-${key}`}>
          {values.map((v) => (
            <option key={v} value={v} />
          ))}
        </datalist>
      ))}

      <div
        className="booking-venues-scroll booking-venues-sticky"
        style={{ "--venues-head-top": `${headTop}px` }}
      >
        <table className="entry-list-table ledger-sheet">
          <colgroup>
            <col className="ledger-col-date" />
            <col className="ledger-col-description" />
            <col className="ledger-col-counterparty" />
            <col className="ledger-col-category" />
            {showIn && <col className="ledger-col-amount" />}
            {showOut && <col className="ledger-col-amount" />}
            {showAdvanced && <col className="ledger-col-advanced" />}
            <col className="ledger-col-date" />
            {isAll && <col className="ledger-col-amount" />}
            {isAll && <col className="ledger-col-amount" />}
            <col className="ledger-col-receipt" />
            <col className="ledger-col-note" />
            <col className="ledger-col-delete" />
          </colgroup>
          <thead>
            <tr>
              <th>Datum</th>
              <th>Buchungstext</th>
              <th>Zahler / Empfänger</th>
              <th>Kategorie</th>
              {showIn && <th className="ledger-num">Ein ({currency})</th>}
              {showOut && <th className="ledger-num">Aus ({currency})</th>}
              {showAdvanced && (
                <th title="Wer die Ausgabe privat bezahlt hat und vom Projekt zurückbekommt">
                  Ausgelegt von
                </th>
              )}
              <th title="Wann das Geld effektiv erhalten / ausbezahlt wurde (bei Auslagen: zurückbezahlt); leer = noch offen">
                Bezahlt am
              </th>
              {isAll && (
                <th className="ledger-num" title="Nur bezahlte Buchungen (Ist)">
                  Saldo Ist
                </th>
              )}
              {isAll && (
                <th
                  className="ledger-num"
                  title="Alle Buchungen, auch offene (Soll)"
                >
                  Saldo erwartet
                </th>
              )}
              <th>Beleg</th>
              <th>Notiz</th>
              <th aria-hidden="true" />
            </tr>
          </thead>
          <tbody>
            {/* Saldovortrag: what the project starts with. */}
            {isAll && (
              <tr className="ledger-opening">
                <td colSpan={8} className="ledger-static">
                  Anfangsbestand
                </td>
                <td>
                  <Cell
                    row="opening"
                    col={COLS.length}
                    numeric
                    value={opening ? toView(opening).toFixed(2) : ""}
                    display={formatMoney(toView(opening))}
                    label="Anfangsbestand"
                    onCommit={saveOpening}
                  />
                </td>
                <td className="ledger-static ledger-num ledger-saldo">
                  {formatMoney(toView(opening))}
                </td>
                <td colSpan={3} className="ledger-static" />
              </tr>
            )}

            {runningRows
              .filter(({ entry }) => visible(entry))
              .map(({ entry, effective: eff, expected: exp }, row) => {
                const amount = toView(entry.amount);
                const inValue =
                  entry.direction === "in" && amount ? amount.toFixed(2) : "";
                const outValue =
                  entry.direction === "out" && amount ? amount.toFixed(2) : "";
                return (
                  <tr key={entry.id}>
                    <td>
                      <Cell
                        row={row}
                        col={COLS.indexOf("date")}
                        value={formatDate(entry.entry_date)}
                        label="Datum"
                        onCommit={(text) => saveDate(entry, text)}
                      />
                    </td>
                    <td>
                      {textCell(entry, row, "description", "Buchungstext")}
                    </td>
                    <td>
                      {textCell(
                        entry,
                        row,
                        "counterparty",
                        "Zahler / Empfänger",
                      )}
                    </td>
                    <td>{textCell(entry, row, "category", "Kategorie")}</td>
                    {showIn && (
                      <td>
                        <Cell
                          row={row}
                          col={COLS.indexOf("in")}
                          numeric
                          value={inValue}
                          display={inValue && formatMoney(inValue)}
                          label="Einnahme"
                          onCommit={(text) => saveAmount(entry, "in", text)}
                        />
                      </td>
                    )}
                    {showOut && (
                      <td>
                        <Cell
                          row={row}
                          col={COLS.indexOf("out")}
                          numeric
                          value={outValue}
                          display={outValue && formatMoney(outValue)}
                          label="Ausgabe"
                          onCommit={(text) => saveAmount(entry, "out", text)}
                        />
                      </td>
                    )}
                    {showAdvanced && (
                      <td>
                        {entry.direction === "out" &&
                          textCell(entry, row, "advanced_by", "Ausgelegt von")}
                      </td>
                    )}
                    <td>
                      <Cell
                        row={row}
                        col={COLS.indexOf("paid_on")}
                        value={entry.paid_on ? formatDate(entry.paid_on) : ""}
                        display={entry.paid_on ? undefined : "offen"}
                        label="Bezahlt am"
                        onCommit={(text) => savePaidOn(entry, text)}
                      />
                    </td>
                    {isAll && (
                      <td
                        className={`ledger-static ledger-num ledger-saldo ${eff < 0 ? "ledger-negative" : ""}`}
                      >
                        {formatMoney(toView(eff))}
                      </td>
                    )}
                    {isAll && (
                      <td
                        className={`ledger-static ledger-num ledger-saldo ${exp < 0 ? "ledger-negative" : ""}`}
                      >
                        {formatMoney(toView(exp))}
                      </td>
                    )}
                    <td>{textCell(entry, row, "receipt_no", "Beleg-Nr.")}</td>
                    <td>{textCell(entry, row, "note", "Notiz")}</td>
                    <td className="ledger-static ledger-delete">
                      {/* Out of the Tab order: Tab goes cell to cell. */}
                      <button
                        type="button"
                        tabIndex={-1}
                        title="Buchung löschen"
                        aria-label="Buchung löschen"
                        onClick={() => handleDeleteEntry(entry.id)}
                      >
                        <Trash size={15} strokeWidth={1.5} />
                      </button>
                    </td>
                  </tr>
                );
              })}

            {/* Always one empty row to type the next Buchung into. */}
            <tr className="ledger-new-row" onBlur={handleNewRowBlur}>
              <td>{newCell("date", "Datum", { placeholder: "heute" })}</td>
              <td>
                {newCell("description", "Buchungstext", {
                  placeholder: "Neue Buchung…",
                })}
              </td>
              <td>{newCell("counterparty", "Zahler / Empfänger")}</td>
              <td>{newCell("category", "Kategorie")}</td>
              {showIn && (
                <td>{newCell("in", "Einnahme", { numeric: true })}</td>
              )}
              {showOut && (
                <td>{newCell("out", "Ausgabe", { numeric: true })}</td>
              )}
              {showAdvanced && (
                <td>{newCell("advanced_by", "Ausgelegt von")}</td>
              )}
              <td>
                {newCell("paid_on", "Bezahlt am", { placeholder: "offen" })}
              </td>
              {isAll && <td className="ledger-static" />}
              {isAll && <td className="ledger-static" />}
              <td>
                {newCell("receipt_no", "Beleg-Nr.", {
                  placeholder: nextReceiptNo(),
                })}
              </td>
              <td>{newCell("note", "Notiz")}</td>
              <td className="ledger-static" />
            </tr>
          </tbody>
          <tfoot>
            {isAll && (
              <>
                <tr className="ledger-foot-total">
                  <td colSpan={4}>Total</td>
                  {footMoney(totals.income)}
                  {footMoney(totals.expense)}
                  <td colSpan={7} />
                </tr>
                {footRow("Ergebnis (Einnahmen − Ausgaben)", {
                  exp: totals.result,
                })}
                {footRow(
                  "Kontostand Ist (bezahlt)",
                  { eff: effective },
                  "ledger-foot-strong",
                  true,
                )}
                {footRow("+ offene Einnahmen", { exp: totals.openIncome })}
                {footRow("− offene Ausgaben", { exp: -totals.openExpense })}
                {footRow(
                  "= Kontostand erwartet",
                  { exp: expected },
                  "ledger-foot-balance",
                  true,
                )}
              </>
            )}
            {isSide && (
              <>
                <tr className="ledger-foot-total">
                  <td colSpan={4}>
                    Total {mode === "in" ? "Einnahmen" : "Ausgaben"}
                  </td>
                  {footMoney(mode === "in" ? totals.income : totals.expense)}
                  <td colSpan={footRest} />
                </tr>
                <tr className="ledger-foot">
                  <td colSpan={4}>davon bezahlt</td>
                  {footMoney(
                    mode === "in"
                      ? totals.income - totals.openIncome
                      : totals.expense - totals.openExpense,
                  )}
                  <td colSpan={footRest} />
                </tr>
                <tr className="ledger-foot">
                  <td colSpan={4}>davon offen</td>
                  {footMoney(
                    mode === "in" ? totals.openIncome : totals.openExpense,
                  )}
                  <td colSpan={footRest} />
                </tr>
              </>
            )}
            {mode === "open" && (
              <>
                <tr className="ledger-foot-total">
                  <td colSpan={4}>Total offen</td>
                  {footMoney(totals.openIncome)}
                  {footMoney(totals.openExpense)}
                  <td colSpan={footRest} />
                </tr>
                <tr className="ledger-foot ledger-foot-balance">
                  <td colSpan={4}>Saldo offene Posten</td>
                  <td colSpan={2} className="ledger-num">
                    {currency}{" "}
                    {formatMoney(
                      toView(totals.openIncome - totals.openExpense),
                    )}
                  </td>
                  <td colSpan={footRest} />
                </tr>
              </>
            )}
          </tfoot>
        </table>
      </div>

      {confirmProjectDelete && (
        <ConfirmDialog
          title="Projekt löschen?"
          message={`Bist du sicher, dass du «${project.name}»${own.length === 0 ? "" : own.length === 1 ? " mit einer Buchung" : ` mit allen ${own.length} Buchungen`} löschen möchtest? Das kann nicht rückgängig gemacht werden.`}
          busy={deleting}
          onConfirm={confirmDelete}
          onCancel={cancelDelete}
        />
      )}
    </>
  );
}

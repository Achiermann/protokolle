"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import toast from "react-hot-toast";
import { Plus, Settings, Trash } from "lucide-react";
import { useFinanceStore } from "../../stores/useFinanceStore";
import EditableField from "../booking/EditableField";
import ConfirmDialog from "../ConfirmDialog";
import { formatDate } from "../booking/bookingFormat";
import DateInput from "../DateInput";
import { useProjectsStore } from "../../stores/useProjectsStore";
import { useBookingStore } from "../../stores/useBookingStore";
import {
  PROJECT_KINDS,
  createProjectOfKind,
  projectKindLabel,
} from "@/lib/projectKinds";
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

// The wanted currency → how to show it. Until the rate has arrived (or if it
// cannot be had) everything stays in CHF, so nothing is ever shown or saved
// at a wrong rate.
function useLedgerCurrency(wanted = "CHF") {
  const rates = useFinanceStore((s) => s.rates);
  const ensureRates = useFinanceStore((s) => s.ensureRates);
  useEffect(() => {
    if (wanted === "CHF") return;
    ensureRates().catch((error) => toast.error(error.message));
  }, [wanted, ensureRates]);
  const rate = wanted === "CHF" ? 1 : rates?.[wanted] || null;
  const factor = rate || 1;
  return {
    currency: rate ? wanted : "CHF",
    toView: (chf) => Number(chf) * factor,
    toChf: (value) => Math.round((value / factor) * 100) / 100,
  };
}

function CurrencyPicker({ value, onChange }) {
  return (
    <select
      className="ledger-currency"
      value={value}
      aria-label="Währung"
      title="Währung der Anzeige (gespeichert wird in CHF)"
      onChange={(e) => onChange(e.target.value)}
    >
      {CURRENCIES.map((c) => (
        <option key={c} value={c}>
          {c}
        </option>
      ))}
    </select>
  );
}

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
  const fetchFinance = useFinanceStore((s) => s.fetchFinance);
  const addProject = useProjectsStore((s) => s.addProject);
  const createBookingProject = useBookingStore((s) => s.createProject);

  const [selected, setSelected] = useState(OVERVIEW);
  const [creating, setCreating] = useState(false);
  // "Neues Projekt": Name, Art and Zeitraum first, as in the Timeline.
  const [showForm, setShowForm] = useState(false);
  const [newName, setNewName] = useState("");
  const [newKind, setNewKind] = useState("sonstige");
  const [newStart, setNewStart] = useState("");
  const [newEnd, setNewEnd] = useState("");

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

  const openForm = () => {
    setNewName("");
    setNewKind("sonstige");
    setNewStart("");
    setNewEnd("");
    setShowForm(true);
  };

  // Made where Protokolle makes it: Tour / Konzertphase / Show as a Booking
  // project, the other kinds as a Timeline project. Its ledger project comes
  // from the database (migration 0053); once loaded, its tab opens.
  const handleCreate = async (e) => {
    e.preventDefault();
    if (!newName.trim() || !newStart || !newEnd) return;
    if (newEnd < newStart) {
      toast.error("Ende liegt vor dem Start");
      return;
    }
    setCreating(true);
    try {
      const { source, item } = await createProjectOfKind(
        {
          name: newName.trim(),
          kind: newKind,
          start_date: newStart,
          end_date: newEnd,
        },
        { addProject, createBookingProject },
      );
      setShowForm(false);
      await fetchFinance({ silent: true });
      const link =
        source === "booking" ? "booking_project_id" : "timeline_project_id";
      const ledger = useFinanceStore
        .getState()
        .projects.find((p) => p[link] === item.id);
      if (ledger) setSelected(ledger.id);
      toast.success("Projekt erstellt");
    } catch (error) {
      toast.error(error.message || "Projekt konnte nicht erstellt werden");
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

        {/* Same tab row as Förderbereiche's Kanton row: Übersicht, then
            every project. */}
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
            onClick={openForm}
            disabled={creating || showForm}
          >
            <Plus size={14} />
            Neues Projekt
          </button>
        </div>

        {showForm && (
          <form
            className="entry-list-detail-panel-member-dropdown entry-list-schedule-popup ledger-new-project project-new-popup"
            onSubmit={handleCreate}
          >
            <div className="entry-list-schedule-popup-row">
              <input
                type="text"
                className="entry-list-schedule-popup-title"
                placeholder="Projekt..."
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                autoFocus
              />
              <select
                aria-label="Art"
                title="Art"
                value={newKind}
                onChange={(e) => setNewKind(e.target.value)}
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
                value={newStart}
                onChange={(value) => {
                  setNewStart(value);
                  // Keep the span valid: an end before the new start follows.
                  if (value && newEnd && newEnd < value) setNewEnd(value);
                }}
                required
              />
              <DateInput
                aria-label="Ende"
                title="Ende"
                value={newEnd}
                min={newStart}
                onChange={setNewEnd}
              />
              <button
                type="submit"
                className="primary"
                disabled={creating || !newName.trim() || !newStart || !newEnd}
              >
                OK
              </button>
              <button
                type="button"
                className="secondary"
                onClick={() => setShowForm(false)}
              >
                Abbrechen
              </button>
            </div>
          </form>
        )}
      </div>

      {loading && !loaded && <p>Buchhaltung wird geladen...</p>}

      {loaded && !project && (
        <Overview
          projects={projects}
          entries={entries}
          onOpenProject={setSelected}
          headTop={toolbarHeight}
        />
      )}

      {loaded && project && (
        <ProjectLedger
          key={project.id}
          project={project}
          entries={entries}
          headTop={toolbarHeight}
          onDeleted={() => setSelected(OVERVIEW)}
        />
      )}
    </div>
  );
}

// *** ÜBERSICHT ***
// Every project with its totals, then the Offene Auslagen and Offene
// Posten across all projects.
function Overview({ projects, entries, onOpenProject, headTop }) {
  // The workspace's Übersicht currency (migration 0058).
  const wanted = useFinanceStore((s) => s.currency);
  const setOverviewCurrency = useFinanceStore((s) => s.setOverviewCurrency);
  const { currency, toView } = useLedgerCurrency(wanted);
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

  if (projects.length === 0) {
    return (
      <div className="entry-list-empty">
        <p>Noch keine Projekte. Mit „+ Neues Projekt“ anlegen.</p>
      </div>
    );
  }

  const money = (n, cls = "") => (
    <td className={`ledger-num ${cls} ${n < 0 ? "ledger-negative" : ""}`}>
      {formatMoney(toView(n))}
    </td>
  );

  return (
    <>
      <div className="ledger-head">
        <h3 className="ledger-project-name">Übersicht</h3>
        <div className="booking-venues-buttons">
          <CurrencyPicker
            value={wanted}
            onChange={(c) =>
              setOverviewCurrency(c).catch((error) =>
                toast.error(error.message),
              )
            }
          />
        </div>
      </div>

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

      {/* Grey box: sets the Auslagen apart from the rest. */}
      {owed.length > 0 && (
        <section className="ledger-owed">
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
                    <td className="ledger-num">
                      {formatMoney(toView(o.amount))}
                    </td>
                    <td />
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="ledger-foot-total">
                  <td colSpan={2}>Total</td>
                  <td className="ledger-num">
                    {currency}{" "}
                    {formatMoney(
                      toView(owed.reduce((sum, o) => sum + o.amount, 0)),
                    )}
                  </td>
                  <td />
                </tr>
              </tfoot>
            </table>
          </div>
        </section>
      )}

      <OpenItems
        projects={projects}
        entries={entries}
        onOpenProject={onOpenProject}
        currency={currency}
        toView={toView}
      />
    </>
  );
}

// Übersicht › Offene Posten: every Buchung not yet paid ("Bezahlt am"
// empty) across all projects — money still to come in or go out, oldest
// first; a click opens its project.
function OpenItems({ projects, entries, onOpenProject, currency, toView }) {
  const projectById = useMemo(
    () => new Map(projects.map((p) => [p.id, p])),
    [projects],
  );
  const rows = useMemo(
    () =>
      entries
        .filter(
          (e) =>
            !e.paid_on && Number(e.amount) && projectById.has(e.project_id),
        )
        .sort(compareEntries),
    [entries, projectById],
  );
  if (rows.length === 0) return null;
  const totals = totalsOf(rows);

  return (
    <>
      <h3 className="ledger-subtitle">Offene Posten</h3>
      <div className="booking-venues-scroll">
        <table className="entry-list-table booking-venues-table ledger-table">
          <thead>
            <tr>
              <th>Datum</th>
              <th>Projekt</th>
              <th>Buchungstext</th>
              <th>Zahler / Empfänger</th>
              <th className="ledger-num">Einnahme</th>
              <th className="ledger-num">Ausgabe</th>
              <th>Ausgelegt von</th>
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
                <td className="ledger-num">
                  {e.direction === "in" ? formatMoney(toView(e.amount)) : ""}
                </td>
                <td className="ledger-num">
                  {e.direction === "out" ? formatMoney(toView(e.amount)) : ""}
                </td>
                <td>{(e.direction === "out" && e.advanced_by) || ""}</td>
                <td>{e.receipt_no || "—"}</td>
                <td />
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="ledger-foot-total">
              <td colSpan={4}>Total offen</td>
              <td className="ledger-num">
                {formatMoney(toView(totals.income))}
              </td>
              <td className="ledger-num">
                {formatMoney(toView(totals.expense))}
              </td>
              <td colSpan={3} />
            </tr>
            <tr className="ledger-foot ledger-foot-balance">
              <td colSpan={4}>Saldo offene Posten</td>
              <td
                colSpan={2}
                className={`ledger-num ${totals.result < 0 ? "ledger-negative" : ""}`}
              >
                {currency} {formatMoney(toView(totals.result))}
              </td>
              <td colSpan={3} />
            </tr>
          </tfoot>
        </table>
      </div>
    </>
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

function ProjectLedger({ project, entries, headTop, onDeleted }) {
  const updateProject = useFinanceStore((s) => s.updateProject);
  const deleteProject = useFinanceStore((s) => s.deleteProject);
  const createEntry = useFinanceStore((s) => s.createEntry);
  const updateEntry = useFinanceStore((s) => s.updateEntry);
  const deleteEntry = useFinanceStore((s) => s.deleteEntry);
  const wanted = project.currency || "CHF";
  const { currency, toView, toChf } = useLedgerCurrency(wanted);
  // Zahnrad: the project's settings instead of the journal.
  const [showSettings, setShowSettings] = useState(false);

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
      // Linked: gone in Booking / the Timeline too (the server deleted it
      // there) — drop it from those lists without a reload.
      if (project.booking_project_id) {
        const id = project.booking_project_id;
        useBookingStore.setState((state) => ({
          projects: state.projects.filter((p) => p.id !== id),
          shows: state.shows.filter((sh) => sh.project_id !== id),
          projectMembers: state.projectMembers.filter(
            (m) => m.project_id !== id,
          ),
          projectVenues: state.projectVenues.filter((v) => v.project_id !== id),
        }));
      }
      if (project.timeline_project_id) {
        const id = project.timeline_project_id;
        useProjectsStore.setState((state) => ({
          projects: state.projects.filter((p) => p.id !== id),
        }));
      }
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
          <span className="ledger-source" title={`Auch in ${source}`}>
            aus {source}
          </span>
        )}
        <div className="booking-venues-buttons">
          <CurrencyPicker
            value={wanted}
            onChange={(c) =>
              save(() => updateProject(project.id, { currency: c }))
            }
          />
          <button
            type="button"
            className={`ledger-settings-button ${showSettings ? "active" : ""}`}
            aria-pressed={showSettings}
            title="Projekteinstellungen"
            aria-label="Projekteinstellungen"
            onClick={() => setShowSettings((v) => !v)}
          >
            <Settings size={16} strokeWidth={1.5} />
          </button>
        </div>
      </div>

      {showSettings && (
        <ProjectSettings
          project={project}
          onDelete={() => setConfirmProjectDelete(true)}
        />
      )}

      {!showSettings && (
        <>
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
                <col className="ledger-col-amount" />
                <col className="ledger-col-amount" />
                <col className="ledger-col-advanced" />
                <col className="ledger-col-date" />
                <col className="ledger-col-amount" />
                <col className="ledger-col-amount" />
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
                  <th className="ledger-num">Ein ({currency})</th>
                  <th className="ledger-num">Aus ({currency})</th>
                  <th title="Wer die Ausgabe privat bezahlt hat und vom Projekt zurückbekommt">
                    Ausgelegt
                  </th>
                  <th title="Wann das Geld effektiv erhalten / ausbezahlt wurde (bei Auslagen: zurückbezahlt); leer = noch offen">
                    Bezahlt
                  </th>
                  <th
                    className="ledger-num"
                    title="Saldo Ist: nur bezahlte Buchungen"
                  >
                    Ist
                  </th>
                  <th
                    className="ledger-num"
                    title="Saldo Soll: alle Buchungen, auch offene"
                  >
                    Soll
                  </th>
                  <th>Beleg</th>
                  <th>Notiz</th>
                  <th aria-hidden="true" />
                </tr>
              </thead>
              <tbody>
                {/* Saldovortrag: what the project starts with. */}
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

                {runningRows.map(
                  ({ entry, effective: eff, expected: exp }, row) => {
                    const amount = toView(entry.amount);
                    const inValue =
                      entry.direction === "in" && amount
                        ? amount.toFixed(2)
                        : "";
                    const outValue =
                      entry.direction === "out" && amount
                        ? amount.toFixed(2)
                        : "";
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
                        <td>
                          {entry.direction === "out" &&
                            textCell(
                              entry,
                              row,
                              "advanced_by",
                              "Ausgelegt von",
                            )}
                        </td>
                        <td>
                          <Cell
                            row={row}
                            col={COLS.indexOf("paid_on")}
                            value={
                              entry.paid_on ? formatDate(entry.paid_on) : ""
                            }
                            display={entry.paid_on ? undefined : "offen"}
                            label="Bezahlt am"
                            onCommit={(text) => savePaidOn(entry, text)}
                          />
                        </td>
                        <td
                          className={`ledger-static ledger-num ledger-saldo ${eff < 0 ? "ledger-negative" : ""}`}
                        >
                          {formatMoney(toView(eff))}
                        </td>
                        <td
                          className={`ledger-static ledger-num ledger-saldo ${exp < 0 ? "ledger-negative" : ""}`}
                        >
                          {formatMoney(toView(exp))}
                        </td>
                        <td>
                          {textCell(entry, row, "receipt_no", "Beleg-Nr.")}
                        </td>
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
                  },
                )}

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
                  <td>{newCell("in", "Einnahme", { numeric: true })}</td>
                  <td>{newCell("out", "Ausgabe", { numeric: true })}</td>
                  <td>{newCell("advanced_by", "Ausgelegt von")}</td>
                  <td>
                    {newCell("paid_on", "Bezahlt am", { placeholder: "offen" })}
                  </td>
                  <td className="ledger-static" />
                  <td className="ledger-static" />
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
                {footRow("offene Einnahmen", { exp: totals.openIncome })}
                {footRow("offene Ausgaben", { exp: -totals.openExpense })}
                {footRow(
                  "Kontostand erwartet",
                  { exp: expected },
                  "ledger-foot-balance",
                  true,
                )}
              </tfoot>
            </table>
          </div>
        </>
      )}

      {confirmProjectDelete && (
        <ConfirmDialog
          title="Projekt löschen?"
          message={`Bist du sicher, dass du «${project.name}»${own.length === 0 ? "" : own.length === 1 ? " mit einer Buchung" : ` mit allen ${own.length} Buchungen`} löschen möchtest?${source === "Booking" ? " Es wird auch in Booking gelöscht, mit allen Shows." : source === "Timeline" ? " Es wird auch aus der Timeline gelöscht." : ""} Das kann nicht rückgängig gemacht werden.`}
          busy={deleting}
          onConfirm={confirmDelete}
          onCancel={cancelDelete}
        />
      )}
    </>
  );
}

// *** PROJEKTEINSTELLUNGEN ***
// Zahnrad in a project's head: Name, Zeitraum and Art, as in Booking ›
// Projekt. Name and Zeitraum are saved at the project's source (Booking or
// Timeline), so every app shows the same. Changing the Art moves the project
// to where that Art lives (Tour / Konzertphase / Show → Booking, the others
// → Timeline), Buchungen kept (migration 0059).
// A Finanzen-only project (made here before 0057) has no Zeitraum yet: its
// dates are a draft here; once both are set it becomes a Timeline project
// (Sonstige), or it takes them along when an Art is picked.
function ProjectSettings({ project, onDelete }) {
  const fetchFinance = useFinanceStore((s) => s.fetchFinance);
  const updateFinanceProject = useFinanceStore((s) => s.updateProject);
  const setProjectKind = useFinanceStore((s) => s.setProjectKind);
  const bookingProjects = useBookingStore((s) => s.projects);
  const ensureBooking = useBookingStore((s) => s.ensureBooking);
  const fetchBooking = useBookingStore((s) => s.fetchBooking);
  const updateBookingProject = useBookingStore((s) => s.updateProject);
  const timelineProjects = useProjectsStore((s) => s.projects);
  const ensureProjects = useProjectsStore((s) => s.ensureProjects);
  const fetchProjects = useProjectsStore((s) => s.fetchProjects);
  const updateTimelineProject = useProjectsStore((s) => s.updateProject);
  // Finanzen-only: the Zeitraum typed in before the project has a source.
  const [draftPeriod, setDraftPeriod] = useState({
    start_date: null,
    end_date: null,
  });
  // An Art change is under way (the select stays disabled meanwhile).
  const [changingKind, setChangingKind] = useState(false);

  const isBooking = Boolean(project.booking_project_id);
  const isTimeline = Boolean(project.timeline_project_id);

  useEffect(() => {
    if (isBooking) ensureBooking();
    if (isTimeline) ensureProjects();
  }, [isBooking, isTimeline, ensureBooking, ensureProjects]);

  const sourceProject = isBooking
    ? bookingProjects.find((p) => p.id === project.booking_project_id)
    : isTimeline
      ? timelineProjects.find((p) => p.id === project.timeline_project_id)
      : null;
  const period = sourceProject || draftPeriod;

  // Saves at the source; the ledger project follows (rename trigger, 0053).
  const saveSource = async (updates) => {
    try {
      if (isBooking) {
        await updateBookingProject(sourceProject.id, updates);
      } else {
        await updateTimelineProject(sourceProject.id, updates);
      }
      if (updates.name) await fetchFinance({ silent: true });
    } catch (error) {
      toast.error(error.message);
    }
  };

  const handleRename = async (name) => {
    if (!name) {
      toast.error("Der Projektname darf nicht leer sein");
      return;
    }
    if (!sourceProject) {
      try {
        await updateFinanceProject(project.id, { name });
      } catch (error) {
        toast.error(error.message);
      }
      return;
    }
    await saveSource({ name });
  };

  // Moves the project to its new Art's home, then reloads every list that
  // shows it (Finanzen, Booking, Timeline).
  const changeKind = async (kind, dates = {}) => {
    setChangingKind(true);
    try {
      await setProjectKind(project.id, kind, dates);
      await Promise.all([
        fetchBooking({ silent: true }),
        fetchProjects({ silent: true }),
      ]);
      return true;
    } catch (error) {
      toast.error(error.message);
      return false;
    } finally {
      setChangingKind(false);
    }
  };

  const handleKind = async (kind) => {
    if (sourceProject && kind === sourceProject.kind) return;
    const ok = await changeKind(kind, sourceProject ? {} : draftPeriod);
    if (ok) toast.success(`Art: ${projectKindLabel(kind)}`);
  };

  // Same rules as Booking › Projekt; a Timeline project needs both dates.
  const handlePeriod = async (key, value) => {
    if (!value && isTimeline) {
      toast.error("Timeline-Projekte brauchen Start und Ende");
      return;
    }
    const updates = { [key]: value || null };
    if (
      key === "start_date" &&
      value &&
      period.end_date &&
      period.end_date < value
    )
      updates.end_date = value;
    if (
      key === "end_date" &&
      value &&
      period.start_date &&
      value < period.start_date
    ) {
      toast.error("Ende liegt vor dem Start");
      return;
    }
    if (!sourceProject) {
      const next = { ...draftPeriod, ...updates };
      setDraftPeriod(next);
      // Both dates set: now it can live in the Timeline.
      if (next.start_date && next.end_date) {
        const ok = await changeKind("sonstige", next);
        if (ok) toast.success("Projekt ist jetzt auch in der Timeline");
      }
      return;
    }
    await saveSource(updates);
  };

  const loadingSource = (isBooking || isTimeline) && !sourceProject;
  // Booking's own "other" isn't offered for new projects; keep it selectable
  // here so the select shows the truth.
  const kindOptions =
    sourceProject && !PROJECT_KINDS.some((k) => k.value === sourceProject.kind)
      ? [
          ...PROJECT_KINDS,
          {
            value: sourceProject.kind,
            label: projectKindLabel(sourceProject.kind),
          },
        ]
      : PROJECT_KINDS;

  return (
    <section className="booking-sheet booking-project-panel ledger-settings">
      <h3 className="booking-card-title">Projekt</h3>
      {loadingSource ? (
        <p className="booking-sheet-hint">Projekt wird geladen...</p>
      ) : (
        <dl className="booking-facts">
          <div className="booking-fact">
            <dt>Name</dt>
            <dd>
              <EditableField
                value={sourceProject ? sourceProject.name : project.name}
                label="Projektname"
                onSave={handleRename}
              />
            </dd>
          </div>
          <div className="booking-fact">
            <dt>Zeitraum</dt>
            <dd className="booking-project-period">
              <EditableField
                value={period.start_date}
                type="date"
                label="Start"
                placeholder="Start"
                onSave={(value) => handlePeriod("start_date", value)}
              >
                {period.start_date ? formatDate(period.start_date) : null}
              </EditableField>
              <span aria-hidden="true">–</span>
              <EditableField
                value={period.end_date}
                type="date"
                label="Ende"
                placeholder="Ende"
                onSave={(value) => handlePeriod("end_date", value)}
              >
                {period.end_date ? formatDate(period.end_date) : null}
              </EditableField>
            </dd>
          </div>
          <div className="booking-fact">
            <dt>Art</dt>
            <dd className="ledger-kind">
              <select
                className="ledger-kind-select"
                aria-label="Art"
                value={sourceProject ? sourceProject.kind : ""}
                disabled={changingKind}
                onChange={(e) => handleKind(e.target.value)}
              >
                {!sourceProject && (
                  <option value="" disabled>
                    Nur Finanzen
                  </option>
                )}
                {kindOptions.map((k) => (
                  <option key={k.value} value={k.value}>
                    {k.label}
                  </option>
                ))}
              </select>
              {isBooking && (
                <span className="booking-muted">auch in Booking</span>
              )}
              {isTimeline && (
                <span className="booking-muted">auch in der Timeline</span>
              )}
            </dd>
          </div>
        </dl>
      )}
      {/* Deletes the project everywhere — with its Buchungen, and in
          Booking / the Timeline too (asks first). */}
      <div className="project-delete-row">
        <button
          type="button"
          className="secondary booking-add-button"
          onClick={onDelete}
        >
          <Trash size={14} strokeWidth={1.5} />
          Projekt löschen
        </button>
      </div>
    </section>
  );
}

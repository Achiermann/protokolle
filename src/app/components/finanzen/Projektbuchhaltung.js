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
// Every Buchung has a date, a Beleg-Nr. (numbered per project, so each
// receipt can be found again), a Buchungstext, Zahler / Empfänger, Kategorie
// and Konto (Bank, Kasse, …), and its amount as Einnahme or Ausgabe. The
// Saldo runs from the project's Anfangsbestand; the foot sums Einnahmen and
// Ausgaben, the Ergebnis (Einnahmen − Ausgaben) and the Kontostand.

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
const DEFAULT_ACCOUNTS = ["Bank", "Kasse", "Twint", "PayPal"];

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

// "1'234.50", "1’234,5", "CHF 80" → 1234.5 / 80; "" → null; junk → NaN.
const parseAmount = (text) => {
  if (text === null || text === undefined) return null;
  const clean = String(text)
    .replace(/chf/i, "")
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

const totalsOf = (entries) => {
  let income = 0;
  let expense = 0;
  for (const e of entries) {
    if (e.direction === "in") income += Number(e.amount);
    else expense += Number(e.amount);
  }
  return { income, expense, result: income - expense };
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

        <div className="booking-project-picker" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={view === OVERVIEW}
            className={`booking-project-pill ${view === OVERVIEW ? "active" : ""}`}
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
              className={`booking-project-pill ${view === p.id ? "active" : ""}`}
              onClick={() => setSelected(p.id)}
            >
              {p.name}
            </button>
          ))}
          <button
            type="button"
            className="booking-project-pill booking-add-button"
            onClick={handleNewProject}
            disabled={creating}
          >
            <Plus size={14} />
            Neues Projekt
          </button>
        </div>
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
// Every project with its totals, then Einnahmen / Ausgaben per Kategorie
// across all projects.
function Overview({ projects, entries, onOpenProject, headTop }) {
  const rows = useMemo(
    () =>
      projects.map((p) => {
        const own = entries.filter((e) => e.project_id === p.id);
        const totals = totalsOf(own);
        const last = own.reduce(
          (max, e) => (e.entry_date > max ? e.entry_date : max),
          "",
        );
        return {
          project: p,
          count: own.length,
          last,
          ...totals,
          balance: Number(p.opening_balance) + totals.result,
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
    return { ...totals, balance: opening + totals.result };
  }, [projects, entries]);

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
              <th className="ledger-num">Kontostand</th>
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
                <td className="booking-muted">
                  {sourceLabel(r.project) || "Finanzen"}
                </td>
                <td className="ledger-num">{r.count}</td>
                <td className="ledger-date">
                  {r.last ? formatDate(r.last) : "—"}
                </td>
                <td className="ledger-num">{formatMoney(r.income)}</td>
                <td className="ledger-num">{formatMoney(r.expense)}</td>
                <td className="ledger-num">{formatMoney(r.result)}</td>
                <td className="ledger-num ledger-strong">
                  {formatMoney(r.balance)}
                </td>
                <td />
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="ledger-foot-total">
              <td colSpan={4}>Total alle Projekte</td>
              <td className="ledger-num">{formatMoney(grand.income)}</td>
              <td className="ledger-num">{formatMoney(grand.expense)}</td>
              <td className="ledger-num">{formatMoney(grand.result)}</td>
              <td className="ledger-num">CHF {formatMoney(grand.balance)}</td>
              <td />
            </tr>
          </tfoot>
        </table>
      </div>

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
                    <td className={c.category ? "" : "booking-muted"}>
                      {c.category || "Ohne Kategorie"}
                    </td>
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

// *** PROJEKT ***
function ProjectLedger({ project, entries, headTop, onDeleted }) {
  const updateProject = useFinanceStore((s) => s.updateProject);
  const deleteProject = useFinanceStore((s) => s.deleteProject);
  const createEntry = useFinanceStore((s) => s.createEntry);
  const updateEntry = useFinanceStore((s) => s.updateEntry);
  const deleteEntry = useFinanceStore((s) => s.deleteEntry);

  const [adding, setAdding] = useState(false);
  // { kind: "entry", entry } | { kind: "project" } while the dialog is open.
  const [pendingDelete, setPendingDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const cancelDelete = useCallback(() => setPendingDelete(null), []);

  const own = useMemo(
    () =>
      entries.filter((e) => e.project_id === project.id).sort(compareEntries),
    [entries, project.id],
  );
  const source = sourceLabel(project);
  const opening = Number(project.opening_balance);
  const totals = totalsOf(own);
  const balance = opening + totals.result;

  // Suggestions come from every project of the workspace.
  const suggestions = useMemo(
    () => ({
      category: uniqueSorted([
        ...DEFAULT_CATEGORIES,
        ...entries.map((e) => e.category),
      ]),
      account: uniqueSorted([
        ...DEFAULT_ACCOUNTS,
        ...entries.map((e) => e.account),
      ]),
      counterparty: uniqueSorted(entries.map((e) => e.counterparty)),
    }),
    [entries],
  );

  // Running Saldo after each Buchung.
  const runningRows = useMemo(() => {
    let saldo = opening;
    return own.map((entry) => {
      saldo += signed(entry);
      return { entry, saldo };
    });
  }, [own, opening]);

  const save = async (fn) => {
    try {
      await fn();
    } catch (error) {
      toast.error(error.message);
    }
  };

  const saveEntry = (id, updates) => save(() => updateEntry(id, updates));

  // Einnahme / Ausgabe cell: a value moves the Buchung to that side; a
  // negative one to the other side; clearing it sets the amount to 0.
  const saveAmount = (entry, side, text) => {
    const value = parseAmount(text);
    if (value === null) {
      if (entry.direction === side) return saveEntry(entry.id, { amount: 0 });
      return undefined;
    }
    if (!Number.isFinite(value)) {
      toast.error("Ungültiger Betrag");
      return undefined;
    }
    const direction = value < 0 ? (side === "in" ? "out" : "in") : side;
    return saveEntry(entry.id, { direction, amount: Math.abs(value) });
  };

  const saveOpening = (text) => {
    const value = parseAmount(text);
    if (value !== null && !Number.isFinite(value)) {
      toast.error("Ungültiger Betrag");
      return undefined;
    }
    return save(() =>
      updateProject(project.id, { opening_balance: value ?? 0 }),
    );
  };

  // A new Buchung: today, next Beleg-Nr. of the project, filled in inline.
  const handleNewEntry = async () => {
    const highest = own.reduce((max, e) => {
      const n = parseInt(e.receipt_no, 10);
      return Number.isFinite(n) && n > max ? n : max;
    }, 0);
    setAdding(true);
    try {
      await createEntry({
        project_id: project.id,
        entry_date: todayIso(),
        receipt_no: String(highest + 1),
      });
    } catch (error) {
      toast.error(error.message);
    } finally {
      setAdding(false);
    }
  };

  const confirmDelete = async () => {
    setDeleting(true);
    try {
      if (pendingDelete.kind === "project") {
        await deleteProject(project.id);
        onDeleted();
      } else {
        await deleteEntry(pendingDelete.entry.id);
      }
      setPendingDelete(null);
    } catch (error) {
      toast.error(error.message);
    } finally {
      setDeleting(false);
    }
  };

  const text = (entry, field, label) => (
    <EditableField
      value={entry[field]}
      label={label}
      suggestions={suggestions[field]}
      onSave={(value) => saveEntry(entry.id, { [field]: value })}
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
            className="booking-muted ledger-source"
            title={`Name und Löschen in ${source}`}
          >
            aus {source}
          </span>
        )}
        <div className="booking-venues-buttons">
          {!source && (
            <button
              type="button"
              className="secondary booking-add-button"
              onClick={() => setPendingDelete({ kind: "project" })}
            >
              <Trash size={14} strokeWidth={1.5} />
              Projekt löschen
            </button>
          )}
          <button
            type="button"
            className="secondary booking-add-button"
            onClick={handleNewEntry}
            disabled={adding}
          >
            <Plus size={14} />
            Neue Buchung
          </button>
        </div>
      </div>

      <div
        className="booking-venues-scroll booking-venues-sticky"
        style={{ "--venues-head-top": `${headTop}px` }}
      >
        <table className="entry-list-table booking-venues-table ledger-table ledger-journal">
          <thead>
            <tr>
              <th>Datum</th>
              <th>Beleg</th>
              <th>Buchungstext</th>
              <th>Zahler / Empfänger</th>
              <th>Kategorie</th>
              <th>Konto</th>
              <th className="ledger-num">Einnahme</th>
              <th className="ledger-num">Ausgabe</th>
              <th className="ledger-num">Saldo</th>
              <th>Notiz</th>
              <th aria-hidden="true" />
            </tr>
          </thead>
          <tbody>
            {/* Saldovortrag: what the project starts with. */}
            <tr className="entry-list-table-row ledger-opening">
              <td colSpan={8}>Anfangsbestand</td>
              <td className="ledger-num">
                <EditableField
                  value={opening ? opening.toFixed(2) : null}
                  label="Anfangsbestand"
                  placeholder={formatMoney(0)}
                  onSave={saveOpening}
                >
                  {formatMoney(opening)}
                </EditableField>
              </td>
              <td colSpan={2} />
            </tr>
            {runningRows.map(({ entry, saldo }) => {
              const amount = Number(entry.amount);
              const inValue =
                entry.direction === "in" && amount ? amount.toFixed(2) : null;
              const outValue =
                entry.direction === "out" && amount ? amount.toFixed(2) : null;
              return (
                <tr key={entry.id} className="entry-list-table-row">
                  <td className="ledger-date">
                    <EditableField
                      type="date"
                      value={entry.entry_date}
                      label="Datum"
                      onSave={(iso) =>
                        iso && saveEntry(entry.id, { entry_date: iso })
                      }
                    >
                      {formatDate(entry.entry_date)}
                    </EditableField>
                  </td>
                  <td className="ledger-receipt">
                    {text(entry, "receipt_no", "Beleg-Nr.")}
                  </td>
                  <td className="ledger-wide">
                    {text(entry, "description", "Buchungstext")}
                  </td>
                  <td>{text(entry, "counterparty", "Zahler / Empfänger")}</td>
                  <td>{text(entry, "category", "Kategorie")}</td>
                  <td>{text(entry, "account", "Konto")}</td>
                  <td className="ledger-num">
                    <EditableField
                      value={inValue}
                      label="Einnahme"
                      onSave={(v) => saveAmount(entry, "in", v)}
                    >
                      {inValue && formatMoney(inValue)}
                    </EditableField>
                  </td>
                  <td className="ledger-num">
                    <EditableField
                      value={outValue}
                      label="Ausgabe"
                      onSave={(v) => saveAmount(entry, "out", v)}
                    >
                      {outValue && formatMoney(outValue)}
                    </EditableField>
                  </td>
                  <td
                    className={`ledger-num ledger-saldo ${saldo < 0 ? "ledger-negative" : ""}`}
                  >
                    {formatMoney(saldo)}
                  </td>
                  <td className="ledger-note">
                    <EditableField
                      value={entry.note}
                      label="Notiz"
                      multiline
                      onSave={(value) => saveEntry(entry.id, { note: value })}
                    />
                  </td>
                  <td className="booking-shows-delete">
                    <button
                      type="button"
                      title="Buchung löschen"
                      aria-label="Buchung löschen"
                      onClick={() => setPendingDelete({ kind: "entry", entry })}
                    >
                      <Trash size={15} strokeWidth={1.5} />
                    </button>
                  </td>
                </tr>
              );
            })}
            {own.length === 0 && (
              <tr className="ledger-empty-row">
                <td colSpan={11} className="booking-muted">
                  Noch keine Buchungen. Mit „+ Neue Buchung“ erfassen.
                </td>
              </tr>
            )}
          </tbody>
          <tfoot>
            <tr className="ledger-foot-total">
              <td colSpan={6}>Total</td>
              <td className="ledger-num">{formatMoney(totals.income)}</td>
              <td className="ledger-num">{formatMoney(totals.expense)}</td>
              <td colSpan={3} />
            </tr>
            <tr className="ledger-foot">
              <td colSpan={8}>Ergebnis (Einnahmen − Ausgaben)</td>
              <td
                className={`ledger-num ${totals.result < 0 ? "ledger-negative" : ""}`}
              >
                {formatMoney(totals.result)}
              </td>
              <td colSpan={2} />
            </tr>
            <tr className="ledger-foot ledger-foot-balance">
              <td colSpan={8}>Kontostand</td>
              <td
                className={`ledger-num ${balance < 0 ? "ledger-negative" : ""}`}
              >
                CHF {formatMoney(balance)}
              </td>
              <td colSpan={2} />
            </tr>
          </tfoot>
        </table>
      </div>

      {pendingDelete && (
        <ConfirmDialog
          title={
            pendingDelete.kind === "project"
              ? "Projekt löschen?"
              : "Buchung löschen?"
          }
          message={
            pendingDelete.kind === "project"
              ? `Bist du sicher, dass du «${project.name}»${own.length === 0 ? "" : own.length === 1 ? " mit einer Buchung" : ` mit allen ${own.length} Buchungen`} löschen möchtest? Das kann nicht rückgängig gemacht werden.`
              : `Bist du sicher, dass du die Buchung «${[
                  formatDate(pendingDelete.entry.entry_date),
                  pendingDelete.entry.receipt_no &&
                    `Beleg ${pendingDelete.entry.receipt_no}`,
                  pendingDelete.entry.description,
                ]
                  .filter(Boolean)
                  .join(
                    " · ",
                  )}» löschen möchtest? Das kann nicht rückgängig gemacht werden.`
          }
          busy={deleting}
          onConfirm={confirmDelete}
          onCancel={cancelDelete}
        />
      )}
    </>
  );
}

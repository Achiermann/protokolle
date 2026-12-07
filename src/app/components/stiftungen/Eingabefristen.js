"use client";

import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import {
  getEingabefristen,
  getOldestVerifiedAt,
} from "../../../data/foerderstellen";
import { useFinanceStore } from "../../stores/useFinanceStore";
import { useProjectsStore } from "../../stores/useProjectsStore";
import { useBookingStore } from "../../stores/useBookingStore";
import { filterByTerritories, fittingProjects } from "@/lib/foerderung";
import "../../../styles/entry-list.css";
import "../../../styles/booking/booking.css";
import "../../../styles/stiftungen/eingabefristen.css";

const MONTHS_DE = [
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

// Rows (getEingabefristen) → years › months of dated rows, plus the open
// ones ("laufend").
function buildGrouped(rows) {
  const byYear = new Map();
  const open = [];

  for (const row of rows) {
    if (!row.date) {
      open.push(row);
      continue;
    }
    const [y, m] = row.date.split("-");
    if (!byYear.has(y)) byYear.set(y, new Map());
    const months = byYear.get(y);
    if (!months.has(m)) months.set(m, []);
    months.get(m).push(row);
  }

  const years = Array.from(byYear.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([year, months]) => ({
      year,
      months: Array.from(months.entries())
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([month, monthRows]) => ({
          month,
          items: monthRows
            .slice()
            .sort(
              (a, b) =>
                a.date.localeCompare(b.date) ||
                a.förderstelle.localeCompare(b.förderstelle),
            ),
        })),
    }));
  return { years, open };
}

// Same table as Förderbereiche (Booking › Venues look), black and white:
// Jahr and Monat are plain group rows instead of coloured pills. Only the
// workspace's Territorien Schweiz (plus the nationwide Förderstellen), one
// row per Förderstelle and date; "Eignet sich für" lists the workspace's
// projects a deadline fits (lib/foerderung: by Art, and starting after the
// deadline or, for open ones, after their lead time).
export default function Eingabefristen() {
  // *** VARIABLES ***
  const today = new Date().toISOString().slice(0, 10);
  const territories = useFinanceStore((state) => state.territories);
  const timelineProjects = useProjectsStore((state) => state.projects);
  const bookingProjects = useBookingStore((state) => state.projects);
  const items = filterByTerritories(getEingabefristen(today), territories);
  // Timeline and Booking projects alike, with their Art and Zeitraum.
  const projects = useMemo(
    () => [
      ...timelineProjects.map((p) => ({ ...p, key: `t-${p.id}` })),
      ...bookingProjects.map((p) => ({ ...p, key: `b-${p.id}` })),
    ],
    [timelineProjects, bookingProjects],
  );
  const oldestVerifiedAt = getOldestVerifiedAt();
  const grouped = buildGrouped(items);

  // The column header sticks under the sticky toolbar (as in Förderbereiche).
  const toolbarRef = useRef(null);
  const [toolbarHeight, setToolbarHeight] = useState(0);

  // *** FUNCTIONS/HANDLERS ***
  useEffect(() => {
    useFinanceStore.getState().ensureFinance();
    useProjectsStore.getState().ensureProjects();
    useBookingStore.getState().ensureBooking();
  }, []);

  useEffect(() => {
    const el = toolbarRef.current;
    if (!el) return undefined;
    const measure = () => setToolbarHeight(el.offsetHeight);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const formatDate = (iso) => {
    const [y, m, d] = iso.split("-");
    return `${d}.${m}.${y}`;
  };

  const renderRow = (row) => {
    const fits = fittingProjects(row, projects, today);
    return (
      <tr key={row.id} className="entry-list-table-row">
        <td
          className="eingabefristen-frist"
          title={row.date ? undefined : row.eingabe || undefined}
        >
          {row.date ? formatDate(row.date) : row.eingabe || "laufend"}
        </td>
        <td className="booking-venue-name">{row.förderstelle || "—"}</td>
        <td className="eingabefristen-fits">
          {fits.length > 0 ? (
            fits.map((p) => <span key={p.key}>{p.name}</span>)
          ) : (
            <span className="booking-muted">—</span>
          )}
        </td>
      </tr>
    );
  };

  const groupRow = (key, label, level) => (
    <tr
      key={key}
      className={`eingabefristen-group eingabefristen-group-${level}`}
    >
      <td colSpan={3}>{label}</td>
    </tr>
  );

  return (
    <div className="entry-list eingabefristen">
      <div className="entry-list-toolbar booking-toolbar" ref={toolbarRef}>
        <div className="entry-list-header">
          <h2 className="section-title">Eingabefristen</h2>
        </div>
      </div>

      {items.length === 0 && (
        <p className="eingabefristen-empty">Keine Eingabefristen gefunden.</p>
      )}

      {items.length > 0 && (
        <div
          className="booking-venues-scroll booking-venues-sticky"
          style={{ "--venues-head-top": `${toolbarHeight}px` }}
        >
          {/* Top right of the table, clear of the app switcher above. */}
          {oldestVerifiedAt && (
            <div className="eingabefristen-stand">
              Stand {formatDate(oldestVerifiedAt)}
            </div>
          )}
          <table className="entry-list-table booking-venues-table eingabefristen-table">
            <thead>
              <tr>
                <th>Eingabefrist</th>
                <th>Förderstelle</th>
                <th>Eignet sich für</th>
              </tr>
            </thead>
            <tbody>
              {grouped.years.map((yearGroup) => (
                <Fragment key={yearGroup.year}>
                  {groupRow(`y-${yearGroup.year}`, yearGroup.year, "year")}
                  {yearGroup.months.map((g) => (
                    <Fragment key={`${yearGroup.year}-${g.month}`}>
                      {groupRow(
                        `m-${yearGroup.year}-${g.month}`,
                        MONTHS_DE[parseInt(g.month, 10) - 1],
                        "month",
                      )}
                      {g.items.map(renderRow)}
                    </Fragment>
                  ))}
                </Fragment>
              ))}
              {grouped.open.length > 0 && (
                <Fragment>
                  {groupRow("open", "Laufend", "year")}
                  {grouped.open.map(renderRow)}
                </Fragment>
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

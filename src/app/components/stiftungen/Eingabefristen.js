"use client";

import { Fragment, useEffect, useRef, useState } from "react";
import {
  getFoerderungen,
  getOldestVerifiedAt,
} from "../../../data/foerderstellen";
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

function buildGrouped(items) {
  const byYear = new Map();
  const open = [];

  for (const item of items) {
    if (item.eingabefristen === null) {
      open.push(item);
      continue;
    }

    const dates = Array.isArray(item.eingabefristen) ? item.eingabefristen : [];

    // Fixed deadlines that have all passed: omit until the next dates are published,
    // instead of wrongly suggesting «Ganzjährig offen».
    if (dates.length === 0) continue;

    for (const d of dates) {
      const [y, m] = d.split("-");
      if (!byYear.has(y)) byYear.set(y, new Map());
      const months = byYear.get(y);
      if (!months.has(m)) months.set(m, []);
      months.get(m).push({ ...item, einsendeschluss: d });
    }
  }

  const years = Array.from(byYear.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([year, months]) => ({
      year,
      months: Array.from(months.entries())
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([month, monthItems]) => ({
          month,
          items: monthItems
            .slice()
            .sort((a, b) => a.einsendeschluss.localeCompare(b.einsendeschluss)),
        })),
    }));
  return { years, open };
}

// Same table as Förderbereiche (Booking › Venues look), black and white:
// Jahr and Monat are plain group rows instead of coloured pills.
export default function Eingabefristen() {
  // *** VARIABLES ***
  const today = new Date().toISOString().slice(0, 10);
  const items = getFoerderungen(today);
  const oldestVerifiedAt = getOldestVerifiedAt();
  const grouped = buildGrouped(items);

  // The column header sticks under the sticky toolbar (as in Förderbereiche).
  const toolbarRef = useRef(null);
  const [toolbarHeight, setToolbarHeight] = useState(0);

  // *** FUNCTIONS/HANDLERS ***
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
    if (!iso) return "Ganzjährig offen";
    const [y, m, d] = iso.split("-");
    return `${d}.${m}.${y}`;
  };

  const renderRow = (row) => (
    <tr
      key={`${row.id}-${row.einsendeschluss ?? "open"}`}
      className="entry-list-table-row"
    >
      <td className="eingabefristen-frist">
        {formatDate(row.einsendeschluss)}
      </td>
      <td className="booking-venue-name">{row.förderstelle || "—"}</td>
      <td>{row.förderformat || "—"}</td>
    </tr>
  );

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
        <div className="entry-list-header eingabefristen-header">
          <h2 className="section-title">Eingabefristen</h2>
          {oldestVerifiedAt && (
            <span className="eingabefristen-stand">
              Stand {formatDate(oldestVerifiedAt)}
            </span>
          )}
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
          <table className="entry-list-table booking-venues-table eingabefristen-table">
            <thead>
              <tr>
                <th>Eingabefrist</th>
                <th>Förderstelle</th>
                <th>Förderformat</th>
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
                  {groupRow("open", "Ganzjährig offen", "year")}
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

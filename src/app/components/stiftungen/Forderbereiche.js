"use client";

import { useEffect, useRef, useState } from "react";
import { ExternalLink } from "lucide-react";
import { getFoerderungen } from "../../../data/foerderstellen";
import { formatDate } from "../booking/bookingFormat";
import { useFinanceStore } from "../../stores/useFinanceStore";
import {
  TERRITORIES,
  UEBERGREIFEND,
  filterByTerritories,
} from "@/lib/foerderung";
import "../../../styles/entry-list.css";
import "../../../styles/booking/booking.css";
import "../../../styles/stiftungen/forderbereiche.css";

const PROJEKTE_OPTIONS = [
  "Konzerttournee Inland",
  "Konzerttournee Ausland",
  "Tonträgerproduktion",
  "Promotion und Diffusion",
];

// "Projektförderung … (laufend, 3 Monate vor Projektstart)" → name + note,
// so the note gets its own "Eingabe" column.
const splitFormat = (format) => {
  const match = /^(.*?)\s*\(([^()]*)\)$/.exec(format || "");
  return match
    ? { name: match[1], note: match[2] }
    : { name: format || "", note: null };
};

// Where a program applies: city, else canton, else nationwide.
const regionLabel = (item) =>
  item.stadt
    ? `${item.stadt} (${item.kanton})`
    : item.kanton
      ? `Kanton ${item.kanton}`
      : "Schweiz";

// "https://www.zh.ch/de/…" → "zh.ch"
const hostLabel = (url) =>
  url.replace(/^https?:\/\/(www\.)?/, "").replace(/\/.*$/, "");

// The Kanton row: the workspace's Territorien Schweiz (Einstellungen ›
// Workspace), in their fixed order, then Übergreifend. Without territories:
// every canton that has a Förderstelle, alphabetically.
function buildKantonOptions(items, territories) {
  const set = new Set();
  let hasNull = false;
  for (const item of items) {
    if (item.kanton == null) hasNull = true;
    else set.add(item.kanton);
  }
  const cantons = territories.length
    ? TERRITORIES.filter((t) => territories.includes(t))
    : Array.from(set).sort((a, b) => a.localeCompare(b));
  if (hasNull) cantons.push(UEBERGREIFEND);
  return cantons;
}

function applyFilters(items, activeKantons, activeProjekte) {
  return items.filter((item) => {
    if (activeKantons.size > 0) {
      const itemKanton = item.kanton == null ? UEBERGREIFEND : item.kanton;
      if (!activeKantons.has(itemKanton)) return false;
    }
    if (activeProjekte.size > 0) {
      const bereiche = Array.isArray(item.förderbereiche)
        ? item.förderbereiche
        : [];
      const hasOverlap = bereiche.some((b) => activeProjekte.has(b));
      if (!hasOverlap) return false;
    }
    return true;
  });
}

export default function Forderbereiche() {
  // *** VARIABLES ***
  const today = new Date().toISOString().slice(0, 10);
  const territories = useFinanceStore((state) => state.territories);
  // Only the workspace's cantons and the nationwide Förderstellen.
  const items = filterByTerritories(getFoerderungen(today), territories);
  const [activeKantons, setActiveKantons] = useState(() => new Set());
  const [activeProjekte, setActiveProjekte] = useState(() => new Set());

  // The column header sticks under the sticky toolbar (as in Venues).
  const toolbarRef = useRef(null);
  const [toolbarHeight, setToolbarHeight] = useState(0);

  const kantonOptions = buildKantonOptions(items, territories);
  const filtered = applyFilters(items, activeKantons, activeProjekte);

  // *** FUNCTIONS/HANDLERS ***
  useEffect(() => {
    useFinanceStore.getState().ensureFinance();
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

  const toggle = (set, value, setter) => {
    const next = new Set(set);
    if (next.has(value)) next.delete(value);
    else next.add(value);
    setter(next);
  };

  return (
    <div className="entry-list forderbereiche">
      {/* Same two-row rider as the Booking app (Booking · Shows · Tourplan
          with its second row): first row Kanton, second row Projekte.
          Tabs toggle independently — several can be active per row. */}
      <div className="entry-list-toolbar booking-toolbar" ref={toolbarRef}>
        <div className="entry-list-header">
          <h2 className="section-title">Förderbereiche</h2>
        </div>

        <div className="booking-tabs" role="group" aria-label="Kanton">
          {kantonOptions.map((kanton) => (
            <button
              key={kanton}
              type="button"
              aria-pressed={activeKantons.has(kanton)}
              className={`booking-tab booking-tab-even ${activeKantons.has(kanton) ? "active" : ""}`}
              onClick={() => toggle(activeKantons, kanton, setActiveKantons)}
            >
              {kanton}
            </button>
          ))}
        </div>

        <div
          className="booking-tabs booking-show-tabs"
          role="group"
          aria-label="Projekte"
        >
          {PROJEKTE_OPTIONS.map((projekt) => (
            <button
              key={projekt}
              type="button"
              aria-pressed={activeProjekte.has(projekt)}
              className={`booking-tab booking-tab-even ${activeProjekte.has(projekt) ? "active" : ""}`}
              onClick={() => toggle(activeProjekte, projekt, setActiveProjekte)}
            >
              {projekt}
            </button>
          ))}
        </div>
      </div>

      <div className="forderbereiche-results">
        {filtered.length === 0 && (
          <p className="forderbereiche-empty">Keine passenden Förderstellen.</p>
        )}
        {filtered.length > 0 && (
          <div
            className="booking-venues-scroll booking-venues-sticky"
            style={{ "--venues-head-top": `${toolbarHeight}px` }}
          >
            <table className="entry-list-table booking-venues-table forderbereiche-table">
              <thead>
                <tr>
                  <th>Stelle</th>
                  <th>Fördergefäss</th>
                  <th className="booking-venue-geo">Region</th>
                  <th>Nächste Eingabefrist</th>
                  <th>Eingabe</th>
                  <th>Website</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((item) => {
                  const { name, note } = splitFormat(item.förderformat);
                  const nextDeadline = item.eingabefristen?.[0];
                  return (
                    <tr key={item.id} className="entry-list-table-row">
                      <td className="booking-venue-name">
                        {item.förderstelle}
                      </td>
                      <td>{name || "—"}</td>
                      <td className="booking-venue-geo">{regionLabel(item)}</td>
                      <td className="forderbereiche-frist">
                        {item.eingabefristen === null
                          ? "laufend"
                          : nextDeadline
                            ? formatDate(nextDeadline)
                            : "noch offen"}
                      </td>
                      <td className="booking-muted">{note || "—"}</td>
                      <td>
                        {item.source_url && (
                          <a
                            className="booking-link"
                            href={item.source_url}
                            target="_blank"
                            rel="noreferrer"
                          >
                            <ExternalLink size={14} />
                            {hostLabel(item.source_url)}
                          </a>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

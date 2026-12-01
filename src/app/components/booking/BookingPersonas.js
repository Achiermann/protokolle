"use client";

import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import toast from "react-hot-toast";
import { ArrowDown, ArrowUp, Plus, Search } from "lucide-react";
import { usePersonasStore } from "../../stores/usePersonasStore";
import { useAuthStore } from "../../stores/useAuthStore";
import PersonaDetail, { personaCountryName } from "./PersonaDetail";
import "../../../styles/entry-list.css";
import "../../../styles/booking/booking.css";

const ALL = "ALL";
// Rows rendered at once; "Weitere anzeigen" adds the next batch. Thousands
// of table rows at once make typing in the search sluggish.
const BATCH = 200;

const normalize = (s) =>
  String(s ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();

const SEARCH_FIELDS = [
  "name",
  "agency",
  "function",
  "country",
  "city",
  "website",
  "email",
  "phone",
  "notes",
];
const searchCache = new WeakMap();
const searchText = (p) => {
  let text = searchCache.get(p);
  if (text === undefined) {
    text = normalize(
      [...SEARCH_FIELDS.map((f) => p[f]), personaCountryName(p.country)].join(
        " ",
      ),
    );
    searchCache.set(p, text);
  }
  return text;
};

// "https://www.kiff.ch/" → "kiff.ch"
const websiteLabel = (url) =>
  url.replace(/^https?:\/\/(www\.)?/, "").replace(/\/.*$/, "");

const COLUMNS = [
  { key: "name", label: "Name", value: (p) => p.name },
  { key: "agency", label: "Agentur", value: (p) => p.agency },
  { key: "function", label: "Funktion", value: (p) => p.function },
  {
    key: "country",
    label: "Land",
    value: (p) => personaCountryName(p.country),
  },
  {
    key: "website",
    label: "Website",
    value: (p) => p.website && websiteLabel(p.website),
  },
  { key: "email", label: "E-Mail", value: (p) => p.email },
];

export default function BookingPersonas() {
  // *** VARIABLES ***
  const workspaceId = useAuthStore((state) => state.workspace?.id);
  const personas = usePersonasStore((state) => state.personas);
  const loaded = usePersonasStore((state) => state.loaded);
  const loading = usePersonasStore((state) => state.loading);
  const loadError = usePersonasStore((state) => state.error);
  const ensurePersonas = usePersonasStore((state) => state.ensurePersonas);
  const createPersona = usePersonasStore((state) => state.createPersona);

  const [search, setSearch] = useState("");
  const [country, setCountry] = useState(ALL);
  const [source, setSource] = useState(ALL);
  const [sortBy, setSortBy] = useState("name");
  const [sortDir, setSortDir] = useState("asc");
  const [openId, setOpenId] = useState(null);
  const [limit, setLimit] = useState(BATCH);
  const [creating, setCreating] = useState(false);
  // A persona created here stays on top until the view is left, whatever
  // the sort says, so its card does not jump away while it is being filled.
  const [pinnedId, setPinnedId] = useState(null);
  const toolbarRef = useRef(null);
  const [toolbarHeight, setToolbarHeight] = useState(0);

  // Filter options from the data: countries by name, lists by name.
  const countryOptions = useMemo(() => {
    const codes = [...new Set(personas.map((p) => p.country).filter(Boolean))];
    return codes
      .map((code) => ({ code, name: personaCountryName(code) }))
      .sort((a, b) => a.name.localeCompare(b.name, "de-CH"));
  }, [personas]);
  const sourceOptions = useMemo(
    () =>
      [...new Set(personas.flatMap((p) => p.sources || []))].sort((a, b) =>
        a.localeCompare(b, "de-CH"),
      ),
    [personas],
  );

  // Filter, then sort; empty cells always last.
  const visible = useMemo(() => {
    const column = COLUMNS.find((c) => c.key === sortBy);
    const words = normalize(search).split(/\s+/).filter(Boolean);
    const list = personas.filter(
      (p) =>
        (country === ALL || p.country === country) &&
        (source === ALL || (p.sources || []).includes(source)) &&
        (words.length === 0 || words.every((w) => searchText(p).includes(w))),
    );
    const keyed = list.map((p) => {
      const raw = column.value(p);
      return { p, key: raw ? String(raw).trim() : "" };
    });
    keyed.sort((a, b) => {
      if (!a.key || !b.key) return (a.key ? 0 : 1) - (b.key ? 0 : 1);
      const order = a.key.localeCompare(b.key, "de-CH", {
        sensitivity: "base",
        numeric: true,
      });
      return sortDir === "asc" ? order : -order;
    });
    const sorted = keyed.map((k) => k.p);
    const pinned = sorted.findIndex((p) => p.id === pinnedId);
    if (pinned > 0) sorted.unshift(...sorted.splice(pinned, 1));
    return sorted;
  }, [personas, country, source, search, sortBy, sortDir, pinnedId]);

  // *** FUNCTIONS/HANDLERS ***
  useEffect(() => {
    if (workspaceId) ensurePersonas(workspaceId);
  }, [workspaceId, ensurePersonas]);

  useEffect(() => {
    const el = toolbarRef.current;
    if (!el) return undefined;
    const measure = () => setToolbarHeight(el.offsetHeight);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // A new filter starts at the top of the list again.
  const resetPaging = () => {
    setLimit(BATCH);
    setOpenId(null);
  };

  const handleSort = (key) => {
    if (sortBy === key) setSortDir(sortDir === "asc" ? "desc" : "asc");
    else {
      setSortBy(key);
      setSortDir("asc");
    }
  };

  // A blank persona at the top of the list, its card open for typing.
  const handleNew = async () => {
    setCreating(true);
    try {
      const item = await createPersona({ name: "Neue Persona" });
      setSearch("");
      setCountry(ALL);
      setSource(ALL);
      setLimit(BATCH);
      setPinnedId(item.id);
      setOpenId(item.id);
    } catch (error) {
      toast.error(error.message);
    } finally {
      setCreating(false);
    }
  };

  const renderCell = (key, p) => {
    switch (key) {
      case "name":
        return p.name || "–";
      case "country":
        return p.country && personaCountryName(p.country);
      case "website":
        return (
          p.website && (
            <a
              className="booking-link"
              href={p.website}
              target="_blank"
              rel="noreferrer"
            >
              {websiteLabel(p.website)}
            </a>
          )
        );
      case "email":
        return (
          p.email && (
            <a className="booking-link" href={`mailto:${p.email}`}>
              {p.email}
            </a>
          )
        );
      default:
        return p[key];
    }
  };

  const shown = visible.slice(0, limit);

  return (
    <div className="entry-list booking">
      <div className="entry-list-toolbar booking-toolbar" ref={toolbarRef}>
        <div className="entry-list-header">
          <h2 className="section-title">Persona</h2>
          <button
            type="button"
            className="booking-project-pill booking-add-button"
            onClick={handleNew}
            disabled={creating || !loaded}
          >
            <Plus size={14} />
            Neue Persona
          </button>
        </div>
      </div>

      {loading && !loaded && <p>Personas werden geladen...</p>}
      {loadError && !loaded && <p>{loadError}</p>}

      {loaded && personas.length === 0 && (
        <div className="entry-list-empty">
          <p>Noch keine Personas in diesem Workspace.</p>
        </div>
      )}

      {loaded && personas.length > 0 && (
        <div className="booking-venues-actions booking-personas-actions">
          <label className="booking-venues-search">
            <Search size={14} strokeWidth={1.5} aria-hidden="true" />
            <input
              type="search"
              value={search}
              placeholder="Suchen: Name, Agentur, Funktion, Mail …"
              aria-label="Personas durchsuchen"
              onChange={(e) => {
                setSearch(e.target.value);
                resetPaging();
              }}
              onKeyDown={(e) => e.key === "Escape" && setSearch("")}
            />
          </label>
          <div className="booking-personas-filters">
            <select
              className="booking-personas-filter"
              value={country}
              aria-label="Land"
              onChange={(e) => {
                setCountry(e.target.value);
                resetPaging();
              }}
            >
              <option value={ALL}>Alle Länder</option>
              {countryOptions.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.name}
                </option>
              ))}
            </select>
            <select
              className="booking-personas-filter"
              value={source}
              aria-label="Liste"
              onChange={(e) => {
                setSource(e.target.value);
                resetPaging();
              }}
            >
              <option value={ALL}>Alle Listen</option>
              {sourceOptions.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
            <span className="booking-muted booking-personas-count">
              {visible.length.toLocaleString("de-CH")} Personen
            </span>
          </div>
        </div>
      )}

      {loaded && personas.length > 0 && visible.length === 0 && (
        <div className="entry-list-empty">
          <p>
            {search.trim()
              ? `Keine Treffer für «${search.trim()}».`
              : "Keine Personas mit diesem Filter."}
          </p>
        </div>
      )}

      {shown.length > 0 && (
        <div
          className="booking-venues-scroll booking-venues-sticky"
          style={{ "--venues-head-top": `${toolbarHeight}px` }}
        >
          <table className="entry-list-table booking-venues-table booking-personas-table">
            <thead>
              <tr>
                {COLUMNS.map((c) => (
                  <th
                    key={c.key}
                    className="entry-list-table-th-sortable"
                    aria-sort={
                      sortBy === c.key
                        ? sortDir === "asc"
                          ? "ascending"
                          : "descending"
                        : "none"
                    }
                    onClick={() => handleSort(c.key)}
                  >
                    <span className="booking-sort-head">
                      {c.label}
                      {sortBy === c.key &&
                        (sortDir === "asc" ? (
                          <ArrowUp size={13} strokeWidth={1.5} />
                        ) : (
                          <ArrowDown size={13} strokeWidth={1.5} />
                        ))}
                    </span>
                  </th>
                ))}
                <th className="booking-venue-filler" aria-hidden="true" />
              </tr>
            </thead>
            <tbody>
              {shown.map((p) => (
                <Fragment key={p.id}>
                  <tr
                    className={`entry-list-table-row booking-venue-row ${openId === p.id ? "booking-venue-row-open" : ""}`}
                    aria-expanded={openId === p.id}
                    onClick={(e) => {
                      if (e.target.closest("a, button")) return;
                      setOpenId(openId === p.id ? null : p.id);
                    }}
                  >
                    {COLUMNS.map((c) => (
                      <td
                        key={c.key}
                        className={
                          c.key === "name" ? "booking-venue-name" : undefined
                        }
                      >
                        {renderCell(c.key, p)}
                      </td>
                    ))}
                    <td className="booking-venue-filler" aria-hidden="true" />
                  </tr>
                  {openId === p.id && (
                    <tr className="booking-venue-detail-row">
                      <td colSpan={COLUMNS.length + 1}>
                        <PersonaDetail
                          persona={p}
                          onDeleted={() => setOpenId(null)}
                        />
                      </td>
                    </tr>
                  )}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {visible.length > shown.length && (
        <div className="booking-personas-more">
          <button
            type="button"
            className="member-toggle"
            onClick={() => setLimit(limit + BATCH)}
          >
            Weitere anzeigen (
            {(visible.length - shown.length).toLocaleString("de-CH")})
          </button>
        </div>
      )}
    </div>
  );
}

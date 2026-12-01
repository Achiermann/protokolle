"use client";

import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import toast from "react-hot-toast";
import {
  ArrowDown,
  ArrowUp,
  Globe,
  Mail,
  Phone,
  Plus,
  Search,
} from "lucide-react";
import { usePersonasStore } from "../../stores/usePersonasStore";
import { useAuthStore } from "../../stores/useAuthStore";
import PersonaDetail, { personaCountryName } from "./PersonaDetail";
import "../../../styles/entry-list.css";
import "../../../styles/booking/booking.css";

const ALL = "ALL";
// Rows rendered at once; "Weitere anzeigen" adds the next batch. Thousands
// of table rows at once make typing in the search sluggish.
const BATCH = 200;
// Land filter: these first (Schweiz, Deutschland, Österreich, Grossbritannien).
const FAVOURITE_COUNTRIES = ["CH", "DE", "AT", "GB"];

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
  "contact_person",
  "relation",
  "industry",
  "job_title",
  "region",
  "district",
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
  // Column groups Branche … Bezeichnung and Land … Ort, framed by thin
  // vertical lines: groupStart draws the left one, groupEnd the right one.
  {
    key: "industry",
    label: "Branche",
    groupStart: true,
    value: (p) => p.industry,
  },
  {
    key: "agency",
    label: "Agentur / Act",
    value: (p) => p.agency,
  },
  {
    key: "function",
    label: "Funktion",
    value: (p) => p.function,
  },
  {
    key: "job_title",
    label: "Bezeichnung",
    groupEnd: true,
    value: (p) => p.job_title,
  },
  { key: "relation", label: "Bezug", value: (p) => p.relation },
  // BK = Bezugskontakt (who in the band knows the person).
  {
    key: "contact_person",
    label: "BK",
    title: "Bezugskontakt",
    value: (p) => p.contact_person,
  },
  {
    key: "country",
    label: "Land",
    groupStart: true,
    value: (p) => p.country,
  },
  {
    key: "district",
    label: "Stadtgebiet",
    value: (p) => p.district,
  },
  { key: "city", label: "Ort", groupEnd: true, value: (p) => p.city },
  // Tel / Mail / Web: just an icon in the list (the value on hover and in
  // the card); each sorts "has one" first.
  {
    key: "phone",
    label: "Tel",
    title: "Telefon",
    icon: true,
    value: (p) => (p.phone ? "0" : "1"),
  },
  {
    key: "email",
    label: "Mail",
    title: "E-Mail",
    icon: true,
    value: (p) => (p.email ? "0" : "1"),
  },
  {
    key: "website",
    label: "Web",
    title: "Website",
    icon: true,
    value: (p) => (p.website ? "0" : "1"),
  },
];

// Dropdown filters next to Land / Liste: one per field, options from the data.
const FIELD_FILTERS = [
  { key: "relation", all: "Jeder Bezug" },
  { key: "contact_person", all: "Alle Bezugskontakte" },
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
  // { relation: "Privat", contact_person: "Beda" } — ALL when unset.
  const [fieldFilters, setFieldFilters] = useState({});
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
  // Favourites on top in fixed order, the rest alphabetically below a line.
  const countryOptions = useMemo(() => {
    const codes = new Set(personas.map((p) => p.country).filter(Boolean));
    const toOption = (code) => ({ code, name: personaCountryName(code) });
    return {
      favourites: FAVOURITE_COUNTRIES.map(toOption),
      others: [...codes]
        .filter((code) => !FAVOURITE_COUNTRIES.includes(code))
        .map(toOption)
        .sort((a, b) => a.name.localeCompare(b.name, "de-CH")),
    };
  }, [personas]);
  const sourceOptions = useMemo(
    () =>
      [...new Set(personas.flatMap((p) => p.sources || []))].sort((a, b) =>
        a.localeCompare(b, "de-CH"),
      ),
    [personas],
  );
  const fieldOptions = useMemo(
    () =>
      Object.fromEntries(
        FIELD_FILTERS.map((f) => [
          f.key,
          [...new Set(personas.map((p) => p[f.key]).filter(Boolean))].sort(
            (a, b) => a.localeCompare(b, "de-CH"),
          ),
        ]),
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
        FIELD_FILTERS.every(
          (f) =>
            (fieldFilters[f.key] ?? ALL) === ALL ||
            p[f.key] === fieldFilters[f.key],
        ) &&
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
  }, [
    personas,
    country,
    source,
    fieldFilters,
    search,
    sortBy,
    sortDir,
    pinnedId,
  ]);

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
      setFieldFilters({});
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
        return p.country;
      case "relation":
        return p.relation === "Professionell" ? "Prof." : p.relation;
      case "website":
        return (
          p.website && (
            <a
              className="booking-presence"
              href={p.website}
              target="_blank"
              rel="noreferrer"
              aria-label={`Website: ${websiteLabel(p.website)}`}
            >
              <Globe size={15} strokeWidth={1.5} />
            </a>
          )
        );
      case "email":
        return (
          p.email && (
            <a
              className="booking-presence"
              href={`mailto:${p.email}`}
              aria-label={`Mail an ${p.email}`}
            >
              <Mail size={15} strokeWidth={1.5} />
            </a>
          )
        );
      case "phone":
        return (
          p.phone && (
            <a
              className="booking-presence"
              href={`tel:${p.phone.split("\n")[0].replace(/[^+0-9]/g, "")}`}
              aria-label={`Anrufen: ${p.phone.split("\n")[0]}`}
            >
              <Phone size={15} strokeWidth={1.5} />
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
        <div className="entry-list-header booking-personas-header">
          <h2 className="section-title">Persona</h2>
          {/* In the sticky toolbar, so it stays reachable while scrolling. */}
          <label className="booking-venues-search booking-personas-search">
            <Search size={16} strokeWidth={1.5} aria-hidden="true" />
            <input
              type="search"
              value={search}
              placeholder="Suchbegriff …"
              aria-label="Personas durchsuchen"
              title="Sucht in allen Feldern: Name, Agentur / Act, Funktion, Branche, Ort, Mail, Notizen …"
              disabled={!loaded}
              onChange={(e) => {
                setSearch(e.target.value);
                resetPaging();
              }}
              onKeyDown={(e) => {
                if (e.key !== "Escape") return;
                setSearch("");
                resetPaging();
              }}
            />
          </label>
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
              {countryOptions.favourites.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.name}
                </option>
              ))}
              <option disabled>──────────</option>
              {countryOptions.others.map((c) => (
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
            {FIELD_FILTERS.map((f) =>
              fieldOptions[f.key].length > 0 ? (
                <select
                  key={f.key}
                  className="booking-personas-filter"
                  value={fieldFilters[f.key] ?? ALL}
                  aria-label={COLUMNS.find((c) => c.key === f.key).label}
                  onChange={(e) => {
                    setFieldFilters({
                      ...fieldFilters,
                      [f.key]: e.target.value,
                    });
                    resetPaging();
                  }}
                >
                  <option value={ALL}>{f.all}</option>
                  {fieldOptions[f.key].map((v) => (
                    <option key={v} value={v}>
                      {v}
                    </option>
                  ))}
                </select>
              ) : null,
            )}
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
                    className={`entry-list-table-th-sortable booking-persona-col-${c.key}${c.icon ? " booking-persona-icon-col" : ""}${c.groupStart ? " booking-persona-group-start" : ""}${c.groupEnd ? " booking-persona-group-end" : ""}`}
                    title={c.title}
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
                        className={`booking-persona-col-${c.key}${c.key === "name" ? " booking-venue-name" : ""}${c.icon ? " booking-persona-icon-col" : ""}${c.groupStart ? " booking-persona-group-start" : ""}${c.groupEnd ? " booking-persona-group-end" : ""}`}
                        // Cut-off or abbreviated text: the full value on hover.
                        title={
                          c.key === "country"
                            ? personaCountryName(p.country) || undefined
                            : p[c.key] || undefined
                        }
                      >
                        {/* The div cuts off: max-width on a table cell
                            itself is not reliable across browsers. */}
                        <div className="booking-persona-cell">
                          {renderCell(c.key, p)}
                        </div>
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

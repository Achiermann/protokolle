"use client";

import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import toast from "react-hot-toast";
import {
  ArrowDown,
  ArrowUp,
  Check,
  Mail,
  MapPin,
  Phone,
  Plus,
  Search,
  Trash,
  X,
} from "lucide-react";
import { useBookingStore } from "../../stores/useBookingStore";
import {
  DEFAULT_VENUE_COUNTRY,
  VENUE_KINDS,
  countryName,
  regionLabel,
  venueCountryCodes,
  venueTagHex,
} from "@/lib/bookingFields";
import { formatDate, splitLines } from "./bookingFormat";
import VenueDetail from "./VenueDetail";
import VenueTagBar, { TAG_FILTER_ALL, TAG_FILTER_NONE } from "./VenueTagBar";
import "../../../styles/entry-list.css";
import "../../../styles/booking/booking.css";

const ALL = "ALL";

// Lower case without accents: "Zürich" and "zurich" match each other.
const normalize = (s) =>
  String(s ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();

// Everything the search looks at, cached per venue object (a new object
// arrives whenever the venue is edited, so the cache never goes stale).
const SEARCH_FIELDS = [
  "name",
  "city",
  "canton",
  "country",
  "address",
  "contact_name",
  "contact_email",
  "phone",
  "website",
  "status",
  "played_by",
  "concert_series",
  "next_edition",
];
const searchCache = new WeakMap();
const searchText = (v) => {
  let text = searchCache.get(v);
  if (text === undefined) {
    text = normalize(
      [...SEARCH_FIELDS.map((f) => v[f]), countryName(v.country)].join(" "),
    );
    searchCache.set(v, text);
  }
  return text;
};

const relevantLabel = (v) =>
  v.relevant === true ? "Ja" : v.relevant === false ? "Nein" : null;

// "https://www.kiff.ch/" → "kiff.ch"
const websiteLabel = (url) =>
  url.replace(/^https?:\/\/(www\.)?/, "").replace(/\/.*$/, "");

// Festival "Datum": "19.–25.07.27", "28.01.–21.02.27", "11.09.26",
// "Mai 27", "Pause" or "–". Sorts through the year by month and day of the
// first date, whatever the year (a 26 date stands in for an unknown 27 one);
// a month alone after that month's dates, everything else last.
const EDITION_MONTHS = {
  jan: "01",
  feb: "02",
  mär: "03",
  apr: "04",
  mai: "05",
  jun: "06",
  jul: "07",
  aug: "08",
  sep: "09",
  okt: "10",
  nov: "11",
  dez: "12",
};
const editionSortKey = (text) => {
  if (!text) return null;
  const date = text.match(/^(\d{2})\.(?:–\d{2}\.)?(\d{2})\./);
  if (date) return `${date[2]}-${date[1]}`;
  const month = EDITION_MONTHS[text.slice(0, 3).toLowerCase()];
  return month ? `${month}-99` : null;
};
// Dates of an earlier year (the last edition, 27's not known yet) in grey.
const isPastEdition = (text) => /\.(2[0-6])$|\s(2[0-6])$/.test(text || "");

// Sortable columns. `value` returns what a column sorts by; text compares
// alphabetically (de-CH), the Shows column by its earliest date.
// `tagNames` maps a tag id to its name (Tag column sorts by the names).
const COLUMNS = [
  {
    key: "tags",
    label: "Tag",
    value: (v, shows, tagNames) =>
      (v.tag_ids || [])
        .map((id) => tagNames.get(id))
        .filter(Boolean)
        .sort()
        .join(", "),
  },
  { key: "name", label: "Venue", value: (v) => v.name },
  // Festivals only, right after the name: when the next edition takes place (free text, see
  // editionSortKey).
  {
    key: "next_edition",
    label: "Datum",
    value: (v) => editionSortKey(v.next_edition),
    festivalOnly: true,
  },
  // Only under "Alle": inside one country every row has the same Land.
  { key: "country", label: "Land", value: (v) => v.country, allOnly: true },
  // Kanton / Bundesland / Provinz … — labelled per country tab.
  { key: "canton", label: "Region", value: (v) => v.canton },
  { key: "city", label: "Stadt", value: (v) => v.city },
  { key: "contact", label: "Kontakt", value: (v) => v.contact_name },
  // ✓ / ✗ columns: sort "vorhanden" before "fehlt" (ascending).
  { key: "mail", label: "Mail", value: (v) => (v.contact_email ? "0" : "1") },
  { key: "phone", label: "Tel", value: (v) => (v.phone ? "0" : "1") },
  { key: "status", label: "Status", value: (v) => v.status },
  { key: "relevant", label: "Relevant", value: (v) => relevantLabel(v) },
  { key: "notes", label: "Feedback / Info", value: (v) => v.notes },
  { key: "played_by", label: "Wer hat gespielt?", value: (v) => v.played_by },
  {
    key: "concert_series",
    label: "Konzertreihen",
    value: (v) => v.concert_series,
  },
  { key: "history", label: "Mailverlauf", value: (v) => v.history },
  {
    key: "website",
    label: "Website",
    value: (v) => v.website && websiteLabel(v.website),
  },
  { key: "address", label: "Adresse", value: (v) => v.address },
  { key: "shows", label: "Shows", value: (v, shows) => shows[0]?.show_date },
  { key: "tech", label: "Pult / Tech Specs", value: (v) => v.tech_specs },
];

// The overview shows only these; the other columns stay defined so they can
// come back with one key.
const LIST_COLUMNS = [
  "tags",
  "name",
  "country",
  "canton",
  "next_edition",
  "city",
  "contact",
  "mail",
  "phone",
  "relevant",
];

// Column groups framed by thin vertical lines (as in Persona): Land ·
// Region · Stadt and Kontakt · Mail · Tel. Inside a country tab the Land
// column is gone, so the geo group starts at Region.
const groupClass = (key, country) => {
  const classes = [];
  if (key === (country === ALL ? "country" : "canton") || key === "contact")
    classes.push("booking-group-start");
  if (key === "city" || key === "phone") classes.push("booking-group-end");
  if (key === "tags") classes.push("booking-venue-tags");
  if (["mail", "phone", "relevant"].includes(key))
    classes.push("booking-venue-check");
  return classes.join(" ");
};

// Mail / Tel columns: a thin mail or phone icon linking to the address /
// number, nothing when there is none (same as the Personas list).
const PRESENT_ICON = { size: 15, strokeWidth: 1.5 };
function Presence({ href, title, icon: Icon }) {
  if (!href) return null;
  return (
    <a href={href} title={title} className="booking-presence">
      <Icon {...PRESENT_ICON} aria-label={title} />
    </a>
  );
}

export default function BookingVenues() {
  // *** VARIABLES ***
  const venues = useBookingStore((state) => state.venues);
  const shows = useBookingStore((state) => state.shows);
  const projects = useBookingStore((state) => state.projects);
  const loading = useBookingStore((state) => state.loading);
  const loaded = useBookingStore((state) => state.loaded);
  const ensureBooking = useBookingStore((state) => state.ensureBooking);
  const updateVenue = useBookingStore((state) => state.updateVenue);
  const createVenue = useBookingStore((state) => state.createVenue);
  const deleteVenue = useBookingStore((state) => state.deleteVenue);
  const venueTags = useBookingStore((state) => state.venueTags);
  const toggleVenueTag = useBookingStore((state) => state.toggleVenueTag);
  // Tags row: the tag the Tag column toggles (null = none chosen), and the
  // list filter (all / without tag / one tag id).
  const [activeTagId, setActiveTagId] = useState(null);
  const [tagFilter, setTagFilter] = useState(TAG_FILTER_ALL);
  const tagById = useMemo(
    () => new Map(venueTags.map((t) => [t.id, t])),
    [venueTags],
  );
  const tagNames = useMemo(
    () => new Map(venueTags.map((t) => [t.id, t.name])),
    [venueTags],
  );

  const handleTagCell = async (venue) => {
    if (!activeTagId) {
      toast("Oben zuerst einen Tag anwählen");
      return;
    }
    try {
      await toggleVenueTag(venue.id, activeTagId);
    } catch (error) {
      toast.error(error.message);
    }
  };

  const toggleRelevant = async (venue) => {
    try {
      await updateVenue(venue.id, { relevant: !venue.relevant });
    } catch (error) {
      toast.error(error.message);
    }
  };
  // Upper tab row: Venues (clubs) or Festivals; lower row: the countries.
  const [kind, setKind] = useState("venue");
  const kindInfo = VENUE_KINDS.find((k) => k.key === kind);
  const [country, setCountry] = useState(ALL);
  const [sortBy, setSortBy] = useState("name");
  const [sortDir, setSortDir] = useState("asc");
  // The venue whose detail card is open under its row (one at a time).
  const [openId, setOpenId] = useState(null);
  // Off: only relevant venues. On: the irrelevant ones (Relevant ✗) too.
  const [showIrrelevant, setShowIrrelevant] = useState(false);
  const [search, setSearch] = useState("");
  // "+ Neue Venue / Neues Festival": the unsaved venue, edited in the same
  // card as an opened row; null while closed.
  const [draft, setDraft] = useState(null);
  const [saving, setSaving] = useState(false);
  // The column header sticks right under the (sticky) toolbar, whose height
  // changes with wrapping country tabs — so it is measured.
  const toolbarRef = useRef(null);
  const [toolbarHeight, setToolbarHeight] = useState(0);

  // Fixed countries first, then any other code a venue happens to carry.
  const countryTabs = useMemo(
    () =>
      venueCountryCodes(venues).map((code) => ({
        code,
        name: countryName(code),
      })),
    [venues],
  );

  // Land only under "Alle"; the region column is named after the country.
  const columns = useMemo(
    () =>
      COLUMNS.filter(
        (c) =>
          LIST_COLUMNS.includes(c.key) &&
          (!c.allOnly || country === ALL) &&
          (!c.festivalOnly || kind === "festival") &&
          // The Tag column only once at least one tag exists.
          (c.key !== "tags" || venueTags.length > 0),
      ).map((c) =>
        c.key === "canton" && country !== ALL
          ? { ...c, label: regionLabel(country) }
          : c.key === "name"
            ? { ...c, label: kindInfo.singular }
            : c,
      ),
    [country, kind, kindInfo, venueTags.length],
  );

  // Shows per venue (oldest first), with their project name.
  const showsByVenue = useMemo(() => {
    const projectName = new Map(projects.map((p) => [p.id, p.name]));
    const map = new Map();
    for (const show of shows) {
      if (!show.venue_id) continue;
      if (!map.has(show.venue_id)) map.set(show.venue_id, []);
      map.get(show.venue_id).push({
        ...show,
        projectName: projectName.get(show.project_id),
      });
    }
    for (const list of map.values()) {
      list.sort((a, b) => a.show_date.localeCompare(b.show_date));
    }
    return map;
  }, [shows, projects]);

  // Filter by country tab, then sort. Empty cells always go last, whichever
  // direction is chosen.
  const visibleVenues = useMemo(() => {
    const column = COLUMNS.find((c) => c.key === sortBy);
    // Search: every word must appear somewhere in the venue's text fields.
    const words = normalize(search).split(/\s+/).filter(Boolean);
    const list = venues.filter(
      (v) =>
        (v.kind || "venue") === kind &&
        (country === ALL || v.country === country) &&
        (showIrrelevant || v.relevant !== false) &&
        (tagFilter === TAG_FILTER_ALL ||
          (tagFilter === TAG_FILTER_NONE
            ? !(v.tag_ids || []).some((id) => tagById.has(id))
            : (v.tag_ids || []).includes(tagFilter))) &&
        (words.length === 0 || words.every((w) => searchText(v).includes(w))),
    );
    const keyed = list.map((venue) => {
      const raw = column.value(
        venue,
        showsByVenue.get(venue.id) || [],
        tagNames,
      );
      return { venue, key: raw ? String(raw).trim() : "" };
    });
    keyed.sort((a, b) => {
      if (!a.key || !b.key) return (a.key ? 0 : 1) - (b.key ? 0 : 1);
      const order = a.key.localeCompare(b.key, "de-CH", {
        sensitivity: "base",
        numeric: true,
      });
      return sortDir === "asc" ? order : -order;
    });
    return keyed.map((k) => k.venue);
  }, [
    venues,
    kind,
    country,
    showIrrelevant,
    tagFilter,
    tagById,
    tagNames,
    search,
    sortBy,
    sortDir,
    showsByVenue,
  ]);

  // *** FUNCTIONS/HANDLERS ***
  useEffect(() => {
    ensureBooking();
  }, [ensureBooking]);

  useEffect(() => {
    const el = toolbarRef.current;
    if (!el) return undefined;
    const measure = () => setToolbarHeight(el.offsetHeight);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const handleSort = (key) => {
    if (sortBy === key) {
      setSortDir(sortDir === "asc" ? "desc" : "asc");
    } else {
      setSortBy(key);
      setSortDir("asc");
    }
  };

  const startDraft = () => {
    setDraft({
      kind,
      country: country === ALL ? DEFAULT_VENUE_COUNTRY : country,
      relevant: true,
    });
    setOpenId(null);
  };

  // Name, Land and Stadt are required; empty fields are simply not sent.
  const handleSaveDraft = async () => {
    const missing = [
      ["name", "Name"],
      ["country", "Land"],
      ["city", "Stadt"],
    ]
      .filter(([key]) => !String(draft[key] ?? "").trim())
      .map(([, label]) => label);
    if (missing.length > 0) {
      toast.error(`Bitte ausfüllen: ${missing.join(", ")}`);
      return;
    }
    const fields = Object.fromEntries(
      Object.entries(draft).filter(([, v]) => v !== null && v !== ""),
    );
    setSaving(true);
    try {
      const item = await createVenue(fields);
      setDraft(null);
      // Make sure the new row is visible and opened.
      setKind(item.kind || "venue");
      if (country !== ALL && country !== item.country) setCountry(ALL);
      setSearch("");
      setOpenId(item.id);
      toast.success(`${item.name} gespeichert`);
    } catch (error) {
      toast.error(error.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (venue) => {
    if (!confirm(`«${venue.name}» wirklich löschen?`)) return;
    try {
      await deleteVenue(venue.id);
      if (openId === venue.id) setOpenId(null);
      toast.success(`${venue.name} gelöscht`);
    } catch (error) {
      toast.error(error.message);
    }
  };

  const handleCountry = (code) => {
    setCountry(code);
    // The Land column disappears inside a country; fall back to Venue.
    if (sortBy === "country" && code !== ALL) {
      setSortBy("name");
      setSortDir("asc");
    }
  };

  const renderCell = (key, venue) => {
    switch (key) {
      case "tags": {
        const tags = (venue.tag_ids || [])
          .map((id) => tagById.get(id))
          .filter(Boolean);
        const active = activeTagId && tagById.get(activeTagId);
        const has = active && venue.tag_ids?.includes(activeTagId);
        return (
          <button
            type="button"
            className="venue-tag-cell"
            style={active ? { "--tag-color": venueTagHex(active.color) } : {}}
            title={
              active
                ? `«${active.name}» ${has ? "entfernen" : "setzen"}` +
                  (tags.length
                    ? ` · ${tags.map((t) => t.name).join(", ")}`
                    : "")
                : tags.map((t) => t.name).join(", ") ||
                  "Oben einen Tag anwählen, dann hier klicken"
            }
            onClick={() => handleTagCell(venue)}
          >
            {tags.map((t) => (
              <span
                key={t.id}
                className="venue-tag-dot"
                style={{ background: venueTagHex(t.color) }}
              />
            ))}
            {active && !has && (
              <span className="venue-tag-dot venue-tag-dot-ghost" />
            )}
          </button>
        );
      }
      // Name / Region / Stadt: cut off with … in the Festivals list (CSS);
      // the full text on hover.
      case "name":
      case "city":
      case "canton":
        return (
          <div
            className={`booking-venue-clip booking-venue-clip-${key}`}
            title={venue[key] || undefined}
          >
            {venue[key]}
          </div>
        );
      case "country":
        return venue.country;
      case "next_edition":
        return isPastEdition(venue.next_edition) ? (
          <span
            className="booking-muted"
            title="Letzte Ausgabe – Datum 2027 noch nicht bekannt"
          >
            {venue.next_edition}
          </span>
        ) : (
          venue.next_edition
        );
      case "address":
        return (
          venue.address && (
            <>
              {splitLines(venue.address).map((l) => (
                <div key={l}>{l}</div>
              ))}
              <a
                className="booking-link"
                href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                  `${venue.name}, ${venue.address.replace(/\n/g, ", ")}`,
                )}`}
                target="_blank"
                rel="noreferrer"
              >
                <MapPin size={14} /> Karte
              </a>
            </>
          )
        );
      case "contact":
        // Cut off at 12rem; the full name on hover and in the card.
        return (
          <div
            className="booking-venue-contact-cell"
            title={venue.contact_name || undefined}
          >
            {venue.contact_name || "–"}
          </div>
        );
      case "mail":
        return (
          <Presence
            href={venue.contact_email && `mailto:${venue.contact_email}`}
            title={venue.contact_email}
            icon={Mail}
          />
        );
      case "phone":
        return (
          <Presence
            href={venue.phone && `tel:${venue.phone.replace(/\s+/g, "")}`}
            title={venue.phone}
            icon={Phone}
          />
        );
      case "relevant":
        // Click toggles Ja ⇄ Nein right in the list.
        return (
          <button
            type="button"
            className="booking-presence booking-relevant-toggle"
            title={
              venue.relevant
                ? "Relevant – klicken für Nein"
                : "Nicht relevant – klicken für Ja"
            }
            aria-pressed={venue.relevant}
            onClick={() => toggleRelevant(venue)}
          >
            {venue.relevant ? (
              <Check {...PRESENT_ICON} />
            ) : (
              <X {...PRESENT_ICON} />
            )}
          </button>
        );
      case "status":
        return venue.status;
      case "notes":
        return (
          venue.notes && (
            <div className="booking-pre booking-venue-text">{venue.notes}</div>
          )
        );
      case "played_by":
        return (
          venue.played_by && (
            <div className="booking-pre booking-venue-text">
              {venue.played_by}
            </div>
          )
        );
      case "concert_series":
        return venue.concert_series;
      case "history":
        return (
          venue.history && (
            <details className="booking-details">
              <summary>anzeigen</summary>
              <div className="booking-pre booking-venue-text">
                {venue.history}
              </div>
            </details>
          )
        );
      case "website":
        return (
          venue.website && (
            <a
              className="booking-link"
              href={venue.website}
              target="_blank"
              rel="noreferrer"
            >
              {websiteLabel(venue.website)}
            </a>
          )
        );
      case "shows":
        return (showsByVenue.get(venue.id) || []).map((s) => (
          <div key={s.id}>
            {formatDate(s.show_date)}
            {s.projectName && (
              <span className="booking-muted"> · {s.projectName}</span>
            )}
          </div>
        ));
      case "tech":
        return (
          venue.tech_specs && (
            <details className="booking-details">
              <summary>anzeigen</summary>
              <div className="booking-pre">{venue.tech_specs}</div>
            </details>
          )
        );
      default:
        return null;
    }
  };

  return (
    <div className="entry-list booking">
      <div className="entry-list-toolbar booking-toolbar" ref={toolbarRef}>
        <div className="entry-list-header">
          <h2 className="section-title">Venues / Festivals</h2>
        </div>
        <nav className="booking-tabs" aria-label="Art">
          {VENUE_KINDS.map((k) => (
            <button
              key={k.key}
              type="button"
              className={`booking-tab booking-tab-even ${kind === k.key ? "active" : ""}`}
              onClick={() => {
                setKind(k.key);
                setOpenId(null);
                setDraft((d) => d && { ...d, kind: k.key });
              }}
            >
              {k.label}
            </button>
          ))}
        </nav>
        <nav
          className="booking-tabs booking-show-tabs booking-country-tabs"
          aria-label="Land"
        >
          <button
            type="button"
            className={`booking-tab ${country === ALL ? "active" : ""}`}
            onClick={() => handleCountry(ALL)}
          >
            Alle
          </button>
          {countryTabs.map((tab) => (
            <button
              key={tab.code}
              type="button"
              className={`booking-tab ${country === tab.code ? "active" : ""}`}
              onClick={() => handleCountry(tab.code)}
            >
              {tab.name}
            </button>
          ))}
        </nav>
      </div>

      {loading && !loaded && <p>Venues werden geladen...</p>}

      {loaded && (
        <div className="booking-venues-actions">
          {venues.length > 0 && (
            <label className="booking-venues-search">
              <Search size={14} strokeWidth={1.5} aria-hidden="true" />
              <input
                type="search"
                value={search}
                placeholder="Suchen: Name, Stadt, Region, Kontakt …"
                aria-label={`${kindInfo.label} durchsuchen`}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={(e) => e.key === "Escape" && setSearch("")}
              />
            </label>
          )}
          {/* Tags right after the search: just "+ Tag" until one exists. */}
          <VenueTagBar
            activeTagId={activeTagId}
            onActiveTagChange={setActiveTagId}
            filter={tagFilter}
            onFilterChange={setTagFilter}
          />
          <div className="booking-venues-buttons">
            {venues.length > 0 && (
              <button
                type="button"
                aria-pressed={showIrrelevant}
                className={`member-toggle ${showIrrelevant ? "member-toggle-selected" : ""}`}
                onClick={() => setShowIrrelevant(!showIrrelevant)}
              >
                Irrelevante zeigen
              </button>
            )}
            <button
              type="button"
              className="secondary booking-add-button"
              onClick={startDraft}
              disabled={Boolean(draft)}
            >
              <Plus size={14} />
              {kind === "festival" ? "Neues Festival" : "Neue Venue"}
            </button>
          </div>
        </div>
      )}

      {draft && (
        <div className="booking-venue-new">
          <VenueDetail
            venue={draft}
            onChange={(updates) => setDraft((d) => ({ ...d, ...updates }))}
          />
          <div className="booking-venue-new-actions">
            <span className="booking-muted">
              Pflichtfelder: Name, Land, Stadt
            </span>
            <button
              type="button"
              className="secondary"
              onClick={() => setDraft(null)}
              disabled={saving}
            >
              Abbrechen
            </button>
            <button
              type="button"
              className="primary"
              onClick={handleSaveDraft}
              disabled={saving}
            >
              {saving ? "Wird gespeichert…" : "Speichern"}
            </button>
          </div>
        </div>
      )}

      {loaded && venues.length === 0 && !draft && (
        <div className="entry-list-empty">
          <p>Noch keine Venues in diesem Workspace.</p>
        </div>
      )}

      {loaded && venues.length > 0 && visibleVenues.length === 0 && (
        <div className="entry-list-empty">
          <p>
            {search.trim()
              ? `Keine Treffer für «${search.trim()}».`
              : tagFilter !== TAG_FILTER_ALL
                ? `Keine ${kindInfo.label} mit diesem Tag-Filter.`
                : showIrrelevant
                  ? `Keine ${kindInfo.label} in diesem Land.`
                  : `Keine relevanten ${kindInfo.label} in diesem Land.`}
          </p>
        </div>
      )}

      {visibleVenues.length > 0 && (
        <div
          className="booking-venues-scroll booking-venues-sticky"
          style={{ "--venues-head-top": `${toolbarHeight}px` }}
        >
          <table
            className={`entry-list-table booking-venues-table ${kind === "festival" ? "booking-venues-festivals" : ""} ${activeTagId ? "venue-tagging" : ""}`}
          >
            <thead>
              <tr>
                {columns.map((c) => (
                  <th
                    key={c.key}
                    className={`entry-list-table-th-sortable ${groupClass(c.key, country)}`}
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
                <th className="booking-venue-delete" aria-label="Löschen" />
              </tr>
            </thead>
            <tbody>
              {visibleVenues.map((venue) => (
                <Fragment key={venue.id}>
                  <tr
                    className={`entry-list-table-row booking-venue-row ${openId === venue.id ? "booking-venue-row-open" : ""}`}
                    aria-expanded={openId === venue.id}
                    onClick={(e) => {
                      // The ✓ links (mail / phone) act on their own.
                      if (e.target.closest("a, button")) return;
                      setOpenId(openId === venue.id ? null : venue.id);
                    }}
                  >
                    {columns.map((c) => (
                      <td
                        key={c.key}
                        className={
                          c.key === "name"
                            ? "booking-venue-name"
                            : c.key === "shows"
                              ? "booking-venue-shows"
                              : groupClass(c.key, country) || undefined
                        }
                      >
                        {renderCell(c.key, venue)}
                      </td>
                    ))}
                    <td className="booking-venue-filler" aria-hidden="true" />
                    <td className="booking-venue-delete">
                      <button
                        type="button"
                        className="booking-presence booking-select-toggle"
                        title={`${venue.name} löschen`}
                        aria-label={`${venue.name} löschen`}
                        onClick={() => handleDelete(venue)}
                      >
                        <Trash {...PRESENT_ICON} />
                      </button>
                    </td>
                  </tr>
                  {openId === venue.id && (
                    <tr className="booking-venue-detail-row">
                      <td colSpan={columns.length + 2}>
                        <VenueDetail venue={venue} />
                      </td>
                    </tr>
                  )}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

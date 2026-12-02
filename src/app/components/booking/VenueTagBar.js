"use client";

import { useEffect, useRef, useState } from "react";
import toast from "react-hot-toast";
import { Check, Pencil, Plus, Trash } from "lucide-react";
import { useBookingStore } from "../../stores/useBookingStore";
import { VENUE_TAG_COLORS, venueTagHex } from "@/lib/bookingFields";

// Filter values besides a tag id.
export const TAG_FILTER_ALL = "ALL";
export const TAG_FILTER_NONE = "NONE";

// Venues / Festivals › Tags row above the list.
//  - Click a tag: it becomes the active tag; clicking a venue's Tag cell then
//    puts it on / takes it off. Click again to deselect.
//  - Bearbeiten: rename, recolour (click the dot) and delete tags.
//  - + Tag: a new tag (next unused colour), straight into edit mode.
//  - Filter (right): all, only venues without a tag, or one tag.
export default function VenueTagBar({
  activeTagId,
  onActiveTagChange,
  filter,
  onFilterChange,
}) {
  const tags = useBookingStore((state) => state.venueTags);
  const createVenueTag = useBookingStore((state) => state.createVenueTag);
  const updateVenueTag = useBookingStore((state) => state.updateVenueTag);
  const deleteVenueTag = useBookingStore((state) => state.deleteVenueTag);

  const [editing, setEditing] = useState(false);
  // The tag whose colour palette is open (edit mode only).
  const [paletteFor, setPaletteFor] = useState(null);
  const [focusId, setFocusId] = useState(null);
  const barRef = useRef(null);

  // Close the palette on any click outside it.
  useEffect(() => {
    if (!paletteFor) return undefined;
    const close = (e) => {
      if (!e.target.closest(".venue-tag-palette, .venue-tag-dot-button")) {
        setPaletteFor(null);
      }
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [paletteFor]);

  const run = async (fn) => {
    try {
      return await fn();
    } catch (error) {
      toast.error(error.message);
      return null;
    }
  };

  const handleAdd = async () => {
    const used = new Set(tags.map((t) => t.color));
    const color = (
      VENUE_TAG_COLORS.find((c) => !used.has(c.key)) ||
      VENUE_TAG_COLORS[tags.length % VENUE_TAG_COLORS.length]
    ).key;
    const item = await run(() =>
      createVenueTag({ name: `Tag ${tags.length + 1}`, color }),
    );
    if (item) {
      setEditing(true);
      setFocusId(item.id);
    }
  };

  const handleRename = (tag, value) => {
    const name = value.trim();
    if (!name) {
      toast.error("Tag-Name darf nicht leer sein");
      return false;
    }
    if (name !== tag.name) run(() => updateVenueTag(tag.id, { name }));
    return true;
  };

  const handleDelete = async (tag) => {
    if (
      !confirm(`Tag «${tag.name}» löschen? Er wird von allen Venues entfernt.`)
    )
      return;
    const ok = await run(async () => {
      await deleteVenueTag(tag.id);
      return true;
    });
    if (ok) {
      if (activeTagId === tag.id) onActiveTagChange(null);
      if (filter === tag.id) onFilterChange(TAG_FILTER_ALL);
    }
  };

  return (
    <div className="venue-tag-bar" ref={barRef}>
      <span className="venue-tag-bar-label">Tags</span>
      <div className="venue-tag-list">
        {tags.length === 0 && !editing && (
          <span className="booking-muted venue-tag-empty">Noch keine Tags</span>
        )}
        {tags.map((tag) =>
          editing ? (
            <span key={tag.id} className="venue-tag-chip venue-tag-chip-edit">
              <button
                type="button"
                className="venue-tag-dot-button"
                title="Farbe ändern"
                aria-label={`Farbe von ${tag.name} ändern`}
                onClick={() =>
                  setPaletteFor(paletteFor === tag.id ? null : tag.id)
                }
              >
                <span
                  className="venue-tag-dot"
                  style={{ background: venueTagHex(tag.color) }}
                />
              </button>
              <input
                key={tag.name}
                className="venue-tag-name-input"
                defaultValue={tag.name}
                maxLength={40}
                aria-label="Tag-Name"
                size={Math.max(4, tag.name.length)}
                autoFocus={focusId === tag.id}
                onFocus={(e) => {
                  if (focusId === tag.id) {
                    e.target.select();
                    setFocusId(null);
                  }
                }}
                onBlur={(e) => {
                  if (!handleRename(tag, e.target.value)) {
                    e.target.value = tag.name;
                  }
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") e.target.blur();
                  if (e.key === "Escape") {
                    e.target.value = tag.name;
                    e.target.blur();
                  }
                }}
              />
              <button
                type="button"
                className="venue-tag-icon-button"
                title={`${tag.name} löschen`}
                aria-label={`${tag.name} löschen`}
                onClick={() => handleDelete(tag)}
              >
                <Trash size={13} strokeWidth={1.5} />
              </button>
              {paletteFor === tag.id && (
                <span className="venue-tag-palette" role="listbox">
                  {VENUE_TAG_COLORS.map((c) => (
                    <button
                      key={c.key}
                      type="button"
                      role="option"
                      aria-selected={tag.color === c.key}
                      title={c.label}
                      aria-label={c.label}
                      className="venue-tag-palette-swatch"
                      style={{ background: c.hex }}
                      onClick={() => {
                        setPaletteFor(null);
                        if (c.key !== tag.color)
                          run(() => updateVenueTag(tag.id, { color: c.key }));
                      }}
                    >
                      {tag.color === c.key && (
                        <Check size={11} strokeWidth={3} color="#fff" />
                      )}
                    </button>
                  ))}
                </span>
              )}
            </span>
          ) : (
            <button
              key={tag.id}
              type="button"
              className={`venue-tag-chip ${activeTagId === tag.id ? "venue-tag-chip-active" : ""}`}
              style={{ "--tag-color": venueTagHex(tag.color) }}
              aria-pressed={activeTagId === tag.id}
              title={
                activeTagId === tag.id
                  ? "Aktiv – in der Spalte Tag eine Venue anklicken. Nochmals klicken zum Abwählen."
                  : "Anwählen, dann in der Spalte Tag Venues an- und abwählen"
              }
              onClick={() =>
                onActiveTagChange(activeTagId === tag.id ? null : tag.id)
              }
            >
              <span
                className="venue-tag-dot"
                style={{ background: venueTagHex(tag.color) }}
              />
              {tag.name}
            </button>
          ),
        )}
        <button
          type="button"
          className="venue-tag-tool"
          onClick={handleAdd}
          title="Neuen Tag anlegen"
        >
          <Plus size={13} /> Tag
        </button>
        {tags.length > 0 && (
          <button
            type="button"
            className={`venue-tag-tool ${editing ? "venue-tag-tool-on" : ""}`}
            aria-pressed={editing}
            onClick={() => {
              setEditing(!editing);
              setPaletteFor(null);
              if (!editing) onActiveTagChange(null);
            }}
          >
            {editing ? (
              <>
                <Check size={13} /> Fertig
              </>
            ) : (
              <>
                <Pencil size={13} /> Bearbeiten
              </>
            )}
          </button>
        )}
      </div>
      {tags.length > 0 && (
        <select
          className="booking-personas-filter venue-tag-filter"
          value={filter}
          aria-label="Nach Tag filtern"
          onChange={(e) => onFilterChange(e.target.value)}
        >
          <option value={TAG_FILTER_ALL}>Alle Tags</option>
          <option value={TAG_FILTER_NONE}>Ohne Tag</option>
          <option disabled>──────────</option>
          {tags.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </select>
      )}
    </div>
  );
}

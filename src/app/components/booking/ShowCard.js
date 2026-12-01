"use client";

import toast from "react-hot-toast";
import { MapPin } from "lucide-react";
import { useBookingStore } from "../../stores/useBookingStore";
import EditableField from "./EditableField";
import { MultilineView, SECTIONS } from "./InternSheet";
import { SectionBody } from "./Tourplan";
import { ScheduleField } from "./ScheduleEditor";
import {
  buildShowSections,
  oneLine,
  showTitle,
  showVenue,
} from "./bookingFormat";

// Projekte › Shows: the info card that unfolds under a show's row. The same
// data as the Tourplan sheet (same store, same rows in the database, so both
// stay in sync), laid out compactly: small sections side by side.
//   editable (admins): every field click-to-edit, empty ones shown, from the
//     Intern sheet's field list (SECTIONS). Checklisten stay in the Tourplan.
//   read-only (members): only filled-in fields, like the Public sheet.
export default function ShowCard({ show, venue, editable, onOpenTourplan }) {
  // *** VARIABLES ***
  const updateShow = useBookingStore((state) => state.updateShow);
  const updateVenue = useBookingStore((state) => state.updateVenue);

  // *** FUNCTIONS/HANDLERS ***
  const save = (source, key) => async (value) => {
    try {
      if (source === "venue") await updateVenue(venue.id, { [key]: value });
      else await updateShow(show.id, { [key]: value });
    } catch (error) {
      toast.error(error.message);
    }
  };

  const fact = (key, label, editor) => (
    <div key={key} className="booking-fact">
      <dt>{label}</dt>
      <dd>{editor}</dd>
    </div>
  );

  const editor = (source, key, label, opts = {}) => {
    const row = source === "venue" ? venue : show;
    const value = row?.[key];
    const filled = value !== null && value !== undefined && value !== "";
    return (
      <EditableField
        value={value}
        label={label}
        type={opts.type}
        multiline={opts.multiline}
        placeholder={opts.placeholder}
        onSave={save(source, key)}
      >
        {filled && opts.multiline ? <MultilineView text={value} /> : null}
        {filled && opts.suffix ? `${value}${opts.suffix}` : null}
      </EditableField>
    );
  };

  const renderField = (field) => {
    if (field.display === "schedule") {
      return (
        <div key={field.key} className="booking-edit-bare">
          <ScheduleField
            items={show.schedule_items}
            onSave={save("show", "schedule_items")}
          />
        </div>
      );
    }
    if (field.display === "labeled") {
      return fact(
        field.key,
        <EditableField
          value={show[field.labelKey]}
          label="Art der Unterkunft"
          placeholder="Hotel"
          onSave={save("show", field.labelKey)}
        />,
        editor("show", field.key, "Adresse der Unterkunft", {
          multiline: true,
          placeholder: "Adresse",
        }),
      );
    }
    if (field.source === "venue" && !venue) return null;
    const edit = editor(field.source, field.key, field.label, field);
    if (field.bare) {
      return (
        <div key={field.key} className="booking-edit-bare">
          {edit}
        </div>
      );
    }
    return fact(`${field.source}-${field.key}`, field.label, edit);
  };

  // Datum · Venue · Ort · Veranstaltung · Setlänge · Adresse as the first
  // section, so the card works without the Tourplan header.
  const showFacts = editable
    ? [
        fact(
          "date",
          "Datum",
          editor("show", "show_date", "Datum", { type: "date" }),
        ),
        venue
          ? fact("venue", "Venue", editor("venue", "name", "Venue"))
          : fact(
              "label",
              "Titel",
              editor("show", "label", "Titel", { placeholder: "Offen" }),
            ),
        venue && fact("city", "Ort", editor("venue", "city", "Ort")),
        venue &&
          fact(
            "address",
            "Adresse",
            editor("venue", "address", "Adresse", { multiline: true }),
          ),
        fact(
          "event",
          "Veranstaltung",
          editor("show", "event_name", "Veranstaltung"),
        ),
        fact(
          "set",
          "Setlänge",
          editor("show", "set_length", "Setlänge", {
            placeholder: "z.B. 45–60 min",
          }),
        ),
      ].filter(Boolean)
    : null;

  const sections = editable
    ? SECTIONS.map((section) => ({
        key: section.key,
        title: section.title,
        body: section.fields.map(renderField).filter(Boolean),
      })).filter((s) => s.body.length > 0)
    : buildShowSections(show, venue);

  const venueBlock = editable ? null : showVenue(venue);

  return (
    <div className="booking-sheet booking-show-card">
      <h2 className="booking-show-card-name">
        {showTitle(show, venue) || "Show"}
      </h2>
      <div className="booking-show-card-grid">
        <section className="booking-show-card-section">
          <h3 className="booking-card-title">Show</h3>
          {editable ? (
            <dl className="booking-facts">{showFacts}</dl>
          ) : (
            <dl className="booking-facts">
              {show.event_name &&
                fact("event", "Veranstaltung", show.event_name)}
              {show.set_length &&
                fact("set", "Setlänge", oneLine(show.set_length))}
              {venueBlock &&
                fact(
                  "address",
                  "Adresse",
                  <>
                    {venueBlock.lines.map((line, i) => (
                      <div key={i}>{line}</div>
                    ))}
                    {venueBlock.mapsUrl && (
                      <a
                        className="booking-link"
                        href={venueBlock.mapsUrl}
                        target="_blank"
                        rel="noreferrer"
                      >
                        <MapPin size={14} /> Karte
                      </a>
                    )}
                  </>,
                )}
            </dl>
          )}
        </section>
        {sections.map((section) => (
          <section key={section.key} className="booking-show-card-section">
            <h3 className="booking-card-title">{section.title}</h3>
            {editable ? (
              <dl className="booking-facts">{section.body}</dl>
            ) : (
              <SectionBody section={section} />
            )}
          </section>
        ))}
      </div>
      {onOpenTourplan && (
        <div className="booking-show-card-actions">
          <button type="button" className="secondary" onClick={onOpenTourplan}>
            Im Tourplan öffnen
          </button>
        </div>
      )}
    </div>
  );
}

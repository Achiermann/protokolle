"use client";

import { useMemo } from "react";
import toast from "react-hot-toast";
import { ExternalLink } from "lucide-react";
import { useBookingStore } from "../../stores/useBookingStore";
import {
  DEFAULT_VENUE_COUNTRY,
  VENUE_COUNTRIES,
  VENUE_KINDS,
  VENUE_REGIONS,
  regionLabel,
} from "@/lib/bookingFields";
import EditableField from "./EditableField";
import { formatDate, splitLines } from "./bookingFormat";

const multilineView = (text) =>
  splitLines(text).map((l, i) => <div key={`${i}-${l}`}>{l}</div>);

// The card that opens under a row of the Venues list: every detail of one
// venue, each value click-to-edit (the Venues list is admin-only). The
// project-specific "Feedback / Info" (notes) and the old Mailverlauf
// (history) are deliberately left out.
// With `onChange` the card edits a draft instead (Venues / Festivals "+ Neu"):
// every change goes to onChange(updates), nothing is saved, and the
// Projekte section is left out.
export default function VenueDetail({ venue, onChange }) {
  const updateVenue = useBookingStore((state) => state.updateVenue);
  const projects = useBookingStore((state) => state.projects);
  const shows = useBookingStore((state) => state.shows);
  const country = venue.country || DEFAULT_VENUE_COUNTRY;
  const regions = VENUE_REGIONS[country]?.values;

  // Every project of this workspace that contains the venue — through a gig
  // there and/or its Booking › Auswahl.
  const venueProjects = useMemo(
    () =>
      projects
        .map((p) => ({
          project: p,
          selected: (p.selected_venues ?? []).includes(venue.id),
          dates: shows
            .filter((s) => s.project_id === p.id && s.venue_id === venue.id)
            .map((s) => s.show_date)
            .sort(),
        }))
        .filter((p) => p.selected || p.dates.length > 0),
    [projects, shows, venue.id],
  );

  // *** FUNCTIONS/HANDLERS ***
  const isDraft = Boolean(onChange);
  const update = async (updates) => {
    if (isDraft) {
      onChange(updates);
      return;
    }
    try {
      await updateVenue(venue.id, updates);
    } catch (error) {
      toast.error(error.message);
    }
  };
  const save = (key) => (value) => update({ [key]: value });

  const handleName = (name) => {
    if (!name) {
      toast.error("Der Name darf nicht leer sein");
      return;
    }
    return update({ name });
  };

  const field = (label, key, options = {}) => (
    <div className="booking-fact">
      <dt>{label}</dt>
      <dd>
        <EditableField
          value={venue[key]}
          label={label}
          multiline={options.multiline}
          onSave={save(key)}
        >
          {venue[key] && options.multiline ? multilineView(venue[key]) : null}
        </EditableField>
      </dd>
    </div>
  );

  const select = (label, value, onChange, options) => (
    <div className="booking-fact">
      <dt>{label}</dt>
      <dd>
        <select
          className="booking-venue-detail-select"
          value={value}
          onChange={(e) => onChange(e.target.value)}
        >
          {options.map(([v, text]) => (
            <option key={v} value={v}>
              {text}
            </option>
          ))}
        </select>
      </dd>
    </div>
  );

  return (
    <div className="booking-sheet booking-venue-detail">
      <h2 className="booking-venue-detail-name">
        <EditableField
          value={venue.name}
          label="Name"
          placeholder={isDraft ? "Name eingeben" : undefined}
          onSave={handleName}
        />
      </h2>

      <section>
        <h3 className="booking-card-title">Kontakt</h3>
        <dl className="booking-facts">
          {field("Name", "contact_name")}
          {/* For the automatic Anrede in Mailout (Liebe / Lieber …). */}
          {select(
            "Geschlecht",
            venue.contact_gender || "",
            (next) => update({ contact_gender: next || null }),
            [
              ["", "–"],
              ["M", "M"],
              ["W", "W"],
              ["D", "D"],
            ],
          )}
          {field("E-Mail", "contact_email")}
          {field("Telefon", "phone")}
          {field("Kontaktformular", "contact_url")}
        </dl>
      </section>

      <section>
        <h3 className="booking-card-title">Standort</h3>
        <dl className="booking-facts">
          {select(
            "Land",
            country,
            // A new country invalidates the region (a Kanton is no Bundesland).
            (next) => update({ country: next, canton: null }),
            VENUE_COUNTRIES.map((c) => [c.code, c.name]),
          )}
          {regions &&
            select(
              regionLabel(country),
              venue.canton || "",
              (next) => update({ canton: next || null }),
              [["", "–"], ...regions.map((r) => [r, r])],
            )}
          {field("Stadt", "city")}
          {field("Adresse", "address", { multiline: true })}
        </dl>
      </section>

      {!isDraft && (
        <section>
          <h3 className="booking-card-title">Projekte</h3>
          {venueProjects.length === 0 ? (
            <p className="booking-muted booking-venue-detail-empty">
              In noch keinem Projekt.
            </p>
          ) : (
            <ul className="booking-venue-detail-projects">
              {venueProjects.map(({ project, selected, dates }) => (
                <li key={project.id}>
                  <span className="booking-venue-detail-project">
                    {project.name}
                  </span>
                  {dates.length > 0 && (
                    <span> · {dates.map((d) => formatDate(d)).join(", ")}</span>
                  )}
                  {selected && dates.length === 0 && (
                    <span className="booking-muted"> · in der Auswahl</span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      <section>
        <h3 className="booking-card-title">Infos</h3>
        <dl className="booking-facts">
          {select(
            "Art",
            venue.kind || "venue",
            (next) => update({ kind: next }),
            VENUE_KINDS.map((k) => [k.key, k.singular]),
          )}
          <div className="booking-fact">
            <dt>Website</dt>
            <dd className="booking-venue-detail-website">
              <EditableField
                value={venue.website}
                label="Website"
                onSave={save("website")}
              />
              {venue.website && (
                <a
                  className="booking-link"
                  href={venue.website}
                  target="_blank"
                  rel="noreferrer"
                  aria-label="Website öffnen"
                >
                  <ExternalLink size={14} strokeWidth={1.5} />
                </a>
              )}
            </dd>
          </div>
          {(venue.kind || "venue") === "festival" &&
            field("Nächste Ausgabe", "next_edition")}
          {field("Status", "status")}
          {select(
            "Relevant",
            venue.relevant === false ? "nein" : "ja",
            (v) => update({ relevant: v === "ja" }),
            [
              ["ja", "Ja"],
              ["nein", "Nein"],
            ],
          )}
          {field("Wer hat gespielt?", "played_by", { multiline: true })}
          {field("Konzertreihen", "concert_series")}
          {field("Pult / Tech Specs", "tech_specs", { multiline: true })}
        </dl>
      </section>
    </div>
  );
}

"use client";

import { useState } from "react";
import toast from "react-hot-toast";
import { ExternalLink, Trash2 } from "lucide-react";
import { usePersonasStore } from "../../stores/usePersonasStore";
import { VENUE_COUNTRIES } from "@/lib/bookingFields";
import EditableField from "./EditableField";
import { splitLines } from "./bookingFormat";

// German country names for any ISO code ("DK" → "Dänemark"); the personas
// come from all over the world, not only the venue countries.
let displayNames = null;
export const personaCountryName = (code) => {
  if (!code) return "";
  const fixed = VENUE_COUNTRIES.find((c) => c.code === code);
  if (fixed) return fixed.name;
  try {
    displayNames ??= new Intl.DisplayNames(["de-CH"], { type: "region" });
    return displayNames.of(code) || code;
  } catch {
    return code;
  }
};

const multilineView = (text) =>
  splitLines(text).map((l, i) => <div key={`${i}-${l}`}>{l}</div>);

// The card under a row of the Persona list: every field click-to-edit.
export default function PersonaDetail({ persona, onDeleted }) {
  const updatePersona = usePersonasStore((state) => state.updatePersona);
  const deletePersona = usePersonasStore((state) => state.deletePersona);
  const [confirming, setConfirming] = useState(false);

  // *** FUNCTIONS/HANDLERS ***
  const save = (key) => async (value) => {
    try {
      await updatePersona(persona.id, { [key]: value });
    } catch (error) {
      toast.error(error.message);
    }
  };

  const handleCountry = async (value) => {
    const code = value?.trim().toUpperCase() || null;
    if (code && !/^[A-Z]{2}$/.test(code)) {
      toast.error("Land als Kürzel eingeben, z.B. DE, CH, NL");
      return;
    }
    await save("country")(code);
  };

  const handleDelete = async () => {
    try {
      await deletePersona(persona.id);
      onDeleted?.();
    } catch (error) {
      toast.error(error.message);
    }
  };

  const field = (label, key, options = {}) => (
    <div className="booking-fact">
      <dt>{label}</dt>
      <dd className={options.link ? "booking-venue-detail-website" : undefined}>
        <EditableField
          value={persona[key]}
          label={label}
          multiline={options.multiline}
          onSave={options.onSave || save(key)}
        >
          {options.display
            ? options.display(persona[key])
            : persona[key] && options.multiline
              ? multilineView(persona[key])
              : null}
        </EditableField>
        {options.link && persona[key] && (
          <a
            className="booking-link"
            href={options.link(persona[key])}
            target={key === "website" ? "_blank" : undefined}
            rel="noreferrer"
            aria-label={`${label} öffnen`}
          >
            <ExternalLink size={14} strokeWidth={1.5} />
          </a>
        )}
      </dd>
    </div>
  );

  return (
    <div className="booking-sheet booking-venue-detail booking-persona-detail">
      <h2 className="booking-venue-detail-name">
        <EditableField
          value={persona.name}
          label="Name"
          placeholder="Ohne Namen"
          onSave={save("name")}
        />
      </h2>

      <section>
        <h3 className="booking-card-title">Kontakt</h3>
        <dl className="booking-facts">
          {field("E-Mail", "email", { link: (v) => `mailto:${v}` })}
          {field("Telefon", "phone", {
            multiline: true,
            link: (v) => `tel:${v.split("\n")[0].replace(/[^+0-9]/g, "")}`,
          })}
          {field("Website", "website", { link: (v) => v })}
        </dl>
      </section>

      <section>
        <h3 className="booking-card-title">Arbeit</h3>
        <dl className="booking-facts">
          {field("Agentur / Act", "agency")}
          {field("Branche", "industry")}
          {field("Funktion", "function")}
          {field("Bezeichnung", "job_title")}
        </dl>
      </section>

      <section>
        <h3 className="booking-card-title">Standort</h3>
        <dl className="booking-facts">
          {field("Land", "country", {
            onSave: handleCountry,
            display: (v) => v && `${personaCountryName(v)} (${v})`,
          })}
          {field("Kanton / BL", "region")}
          {field("Stadtgebiet", "district")}
          {field("Ort", "city")}
        </dl>
      </section>

      <section>
        <h3 className="booking-card-title">Infos</h3>
        <dl className="booking-facts">
          {field("Bezug", "relation")}
          {field("Bezugskontakt", "contact_person")}
          {field("Notizen", "notes", { multiline: true })}
          <div className="booking-fact">
            <dt>Listen</dt>
            <dd>
              {persona.sources?.length ? (
                persona.sources.join(", ")
              ) : (
                <span className="booking-muted">von Hand erfasst</span>
              )}
            </dd>
          </div>
        </dl>
        <div className="booking-persona-delete">
          {confirming ? (
            <>
              <span className="booking-muted">Persona löschen?</span>
              <button
                type="button"
                className="member-toggle"
                onClick={handleDelete}
              >
                Ja, löschen
              </button>
              <button
                type="button"
                className="member-toggle"
                onClick={() => setConfirming(false)}
              >
                Abbrechen
              </button>
            </>
          ) : (
            <button
              type="button"
              className="member-toggle"
              onClick={() => setConfirming(true)}
            >
              <Trash2 size={13} strokeWidth={1.5} /> Löschen
            </button>
          )}
        </div>
      </section>
    </div>
  );
}

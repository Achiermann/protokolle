-- Migration 0051: "Nächste Ausgabe" of a festival — when its next edition
-- takes place, as free text ("25.–27.6.2027", "2027, Datum offen", …).
-- Shared fact about the festival, so it lives on booking_venues (not on the
-- per-workspace overlay).

ALTER TABLE protokoll_app.booking_venues
    ADD COLUMN IF NOT EXISTS next_edition TEXT;

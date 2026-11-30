-- Migration 0030: territory of a booking project — the countries (ISO 3166-1
-- alpha-2 codes, as on booking_venues.country) whose venues the project's
-- Booking › Alle Clubs list shows. Empty = no territory chosen yet.

ALTER TABLE protokoll_app.booking_projects
    ADD COLUMN IF NOT EXISTS territories TEXT[] NOT NULL DEFAULT '{}'
        CHECK (array_to_string(territories, ',') ~ '^([A-Z]{2}(,[A-Z]{2})*)?$');

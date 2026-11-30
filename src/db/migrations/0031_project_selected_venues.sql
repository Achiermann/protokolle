-- Migration 0031: venue selection of a booking project — the venues switched
-- on in Booking › Alle Clubs, listed in Booking › Auswahl. Plain id array
-- (like territories); ids of deleted venues are simply ignored by the UI.

ALTER TABLE protokoll_app.booking_projects
    ADD COLUMN IF NOT EXISTS selected_venues UUID[] NOT NULL DEFAULT '{}';

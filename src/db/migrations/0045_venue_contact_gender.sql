-- Migration 0045: Geschlecht of a venue's contact (Venues › Kontakt), for the
-- automatic Anrede in Mailout: W → "Liebe <Vorname>,", M → "Lieber <Vorname>,".
-- NULL = not set.

ALTER TABLE protokoll_app.booking_venues
    ADD COLUMN IF NOT EXISTS contact_gender TEXT;

ALTER TABLE protokoll_app.booking_venues
    DROP CONSTRAINT IF EXISTS booking_venues_contact_gender_check;
ALTER TABLE protokoll_app.booking_venues
    ADD CONSTRAINT booking_venues_contact_gender_check
    CHECK (contact_gender IN ('M', 'W', 'D'));

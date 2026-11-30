-- Migration 0031: phone number of a booking venue's contact (the "Tel"
-- column in the Venues list). Backfills the one number that the Excel import
-- had put into notes as "Telefon: …".

ALTER TABLE protokoll_app.booking_venues
    ADD COLUMN IF NOT EXISTS phone TEXT;

UPDATE protokoll_app.booking_venues
SET phone = substring(notes FROM 'Telefon: (\+?[0-9 ]+)'),
    notes = NULLIF(btrim(regexp_replace(notes, '\n?Telefon: \+?[0-9 ]+', '')), '')
WHERE phone IS NULL AND notes ~ 'Telefon: \+?[0-9 ]+';

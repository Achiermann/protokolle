-- Migration 0028: Swiss canton of a booking venue, as its official
-- two-letter abbreviation (ZH, BE, AG, …). Only meaningful for country = 'CH';
-- the Venues list shows it as the "Kanton" column there.

ALTER TABLE protokoll_app.booking_venues
    ADD COLUMN IF NOT EXISTS canton TEXT
        CHECK (canton IS NULL OR canton ~ '^[A-Z]{2}$');

-- Backfill from the city of every existing (all Swiss) venue.
UPDATE protokoll_app.booking_venues SET canton = CASE city
    WHEN 'Brugg' THEN 'AG'
    WHEN 'Rieden AG' THEN 'AG'
    WHEN 'Düdingen' THEN 'FR'
    WHEN 'Frauenfeld' THEN 'TG'
    WHEN 'La-Chaux-de-Fonds' THEN 'NE'
    WHEN 'La Chaux-de-Fonds' THEN 'NE'
    WHEN 'Winterthur' THEN 'ZH'
    WHEN 'Zürich' THEN 'ZH'
    WHEN 'Zug' THEN 'ZG'
END
WHERE country = 'CH' AND canton IS NULL;

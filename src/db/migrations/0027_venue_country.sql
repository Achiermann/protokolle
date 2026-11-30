-- Migration 0027: country of a booking venue, as an ISO 3166-1 alpha-2 code
-- (CH, DE, GB, …). Drives the country tabs in the Venues list. Every venue
-- that existed before this migration is in Switzerland, hence the default.

ALTER TABLE protokoll_app.booking_venues
    ADD COLUMN IF NOT EXISTS country TEXT NOT NULL DEFAULT 'CH'
        CHECK (country ~ '^[A-Z]{2}$');

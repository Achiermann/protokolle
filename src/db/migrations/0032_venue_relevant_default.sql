-- Migration 0032: every venue is relevant unless marked otherwise. Venues
-- without a value become relevant; new venues start relevant; the value is
-- now always Ja (true) or Nein (false), never empty.

UPDATE protokoll_app.booking_venues SET relevant = true WHERE relevant IS NULL;

ALTER TABLE protokoll_app.booking_venues
    ALTER COLUMN relevant SET DEFAULT true,
    ALTER COLUMN relevant SET NOT NULL;

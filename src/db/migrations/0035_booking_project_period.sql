-- Migration 0035: period (Zeitraum) of a booking project + kind "konzertphase".
-- Booking projects with both dates set appear as project bars on the
-- Protokolle timeline, next to the timeline's own projects (those are
-- "Sonstige" and never show up in Booking). Creating a Tour/Konzertphase from
-- the timeline creates a booking project. Dates are optional: an unset period
-- just keeps the project off the timeline.

ALTER TABLE protokoll_app.booking_projects
    ADD COLUMN IF NOT EXISTS start_date DATE,
    ADD COLUMN IF NOT EXISTS end_date DATE;

ALTER TABLE protokoll_app.booking_projects
    DROP CONSTRAINT IF EXISTS booking_projects_dates_ordered;
ALTER TABLE protokoll_app.booking_projects
    ADD CONSTRAINT booking_projects_dates_ordered
        CHECK (start_date IS NULL OR end_date IS NULL OR end_date >= start_date);

ALTER TABLE protokoll_app.booking_projects
    DROP CONSTRAINT IF EXISTS booking_projects_kind_check;
ALTER TABLE protokoll_app.booking_projects
    ADD CONSTRAINT booking_projects_kind_check
        CHECK (kind IN ('tour', 'konzertphase', 'other'));

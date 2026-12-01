-- Migration 0038: booking project kind "show" — behaves like "konzertphase"
-- (Booking project with Tourplan, created from the timeline).

ALTER TABLE protokoll_app.booking_projects
    DROP CONSTRAINT IF EXISTS booking_projects_kind_check;
ALTER TABLE protokoll_app.booking_projects
    ADD CONSTRAINT booking_projects_kind_check
        CHECK (kind IN ('tour', 'konzertphase', 'show', 'other'));

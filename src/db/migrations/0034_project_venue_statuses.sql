-- Migration 0034: two more Booking › Auswahl statuses — nachgehakt and
-- im_kontakt. contacted_on holds the date the current status was set.

ALTER TABLE protokoll_app.booking_project_venues
    DROP CONSTRAINT IF EXISTS booking_project_venues_status_check;
ALTER TABLE protokoll_app.booking_project_venues
    ADD CONSTRAINT booking_project_venues_status_check
        CHECK (status IN ('nicht_angeschrieben', 'angeschrieben', 'nachgehakt', 'im_kontakt'));

-- Migration 0036: Booking › Auswahl statuses Zusage and Absage. Zusage adds
-- a show for the venue to the project (done by the app); Absage greys out
-- the row.

ALTER TABLE protokoll_app.booking_project_venues
    DROP CONSTRAINT IF EXISTS booking_project_venues_status_check;
ALTER TABLE protokoll_app.booking_project_venues
    ADD CONSTRAINT booking_project_venues_status_check
        CHECK (status IN ('nicht_angeschrieben', 'angeschrieben', 'nachgehakt',
                          'im_kontakt', 'zusage', 'absage'));

-- Migration 0033: per-project booking state of a venue (Booking › Auswahl):
-- Status (nicht angeschrieben / angeschrieben + date), Feedback, Kommentar.
-- One row per project × venue, created on the first edit. Same access as the
-- other booking tables: admins read/write, project members read.

BEGIN;

CREATE TABLE IF NOT EXISTS protokoll_app.booking_project_venues (
    project_id UUID NOT NULL REFERENCES protokoll_app.booking_projects(id) ON DELETE CASCADE,
    venue_id UUID NOT NULL REFERENCES protokoll_app.booking_venues(id) ON DELETE CASCADE,
    workspace_id UUID NOT NULL REFERENCES protokoll_app.workspaces(id) ON DELETE CASCADE,
    status TEXT NOT NULL DEFAULT 'nicht_angeschrieben'
        CHECK (status IN ('nicht_angeschrieben', 'angeschrieben')),
    contacted_on DATE,
    feedback TEXT,
    comment TEXT,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (project_id, venue_id)
);
CREATE INDEX IF NOT EXISTS idx_booking_project_venues_workspace
    ON protokoll_app.booking_project_venues(workspace_id);
CREATE INDEX IF NOT EXISTS idx_booking_project_venues_venue
    ON protokoll_app.booking_project_venues(venue_id);

GRANT ALL ON TABLE protokoll_app.booking_project_venues TO anon, authenticated, service_role;
ALTER TABLE protokoll_app.booking_project_venues ENABLE ROW LEVEL SECURITY;

CREATE POLICY booking_project_venues_admin ON protokoll_app.booking_project_venues
    FOR ALL USING ((SELECT protokoll_app.is_workspace_admin(workspace_id)))
    WITH CHECK ((SELECT protokoll_app.is_workspace_admin(workspace_id)));
CREATE POLICY booking_project_venues_member_select ON protokoll_app.booking_project_venues
    FOR SELECT USING ((SELECT protokoll_app.is_booking_project_member(project_id)));

COMMIT;

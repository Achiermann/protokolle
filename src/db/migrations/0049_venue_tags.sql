-- Migration 0049: colour tags for Venues / Festivals.
--
-- booking_venue_tags — the workspace's tags (name + colour key), defined in
-- the Tags row above the Venues list. position orders them.
-- booking_venues.tag_ids — the tags a venue carries (any number), toggled
-- from the Tag column of the list. Deleting a tag removes it from every
-- venue (trigger below).
--
-- Applied via the Supabase Management API.

BEGIN;

CREATE TABLE IF NOT EXISTS protokoll_app.booking_venue_tags (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    workspace_id UUID NOT NULL REFERENCES protokoll_app.workspaces(id) ON DELETE CASCADE,
    name TEXT NOT NULL CHECK (length(trim(name)) > 0),
    color TEXT NOT NULL,
    position INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_booking_venue_tags_workspace
    ON protokoll_app.booking_venue_tags(workspace_id);

GRANT ALL ON TABLE protokoll_app.booking_venue_tags TO anon, authenticated, service_role;
ALTER TABLE protokoll_app.booking_venue_tags ENABLE ROW LEVEL SECURITY;

CREATE POLICY booking_venue_tags_admin ON protokoll_app.booking_venue_tags
    FOR ALL USING ((SELECT protokoll_app.is_workspace_admin(workspace_id)))
    WITH CHECK ((SELECT protokoll_app.is_workspace_admin(workspace_id)));

ALTER TABLE protokoll_app.booking_venues
    ADD COLUMN IF NOT EXISTS tag_ids UUID[] NOT NULL DEFAULT '{}';

CREATE OR REPLACE FUNCTION protokoll_app.booking_venue_tag_removed()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
    UPDATE protokoll_app.booking_venues
       SET tag_ids = array_remove(tag_ids, OLD.id)
     WHERE workspace_id = OLD.workspace_id
       AND OLD.id = ANY(tag_ids);
    RETURN OLD;
END;
$$;

DROP TRIGGER IF EXISTS booking_venue_tag_removed ON protokoll_app.booking_venue_tags;
CREATE TRIGGER booking_venue_tag_removed
    AFTER DELETE ON protokoll_app.booking_venue_tags
    FOR EACH ROW EXECUTE FUNCTION protokoll_app.booking_venue_tag_removed();

COMMIT;

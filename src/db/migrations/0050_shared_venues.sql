-- Migration 0050: Venues / Festivals are shared by every workspace.
--
-- booking_venues — the facts about a place (name, kind, address, contact,
--   tech specs, who played there …). No workspace any more: one row per
--   venue, readable and editable by the admin of any workspace.
-- booking_venue_workspace — what a workspace keeps about a venue for itself:
--   status, history, notes, relevant, tag_ids. One row per workspace × venue,
--   created on the first edit; no row = the defaults (relevant, no tags).
--
-- The existing values move into booking_venue_workspace under the workspace
-- that owned the venue, so nothing is lost.

BEGIN;

-- 1. Per-workspace overlay.
CREATE TABLE IF NOT EXISTS protokoll_app.booking_venue_workspace (
    workspace_id UUID NOT NULL REFERENCES protokoll_app.workspaces(id) ON DELETE CASCADE,
    venue_id UUID NOT NULL REFERENCES protokoll_app.booking_venues(id) ON DELETE CASCADE,
    status TEXT,
    history TEXT,
    notes TEXT,
    relevant BOOLEAN NOT NULL DEFAULT true,
    tag_ids UUID[] NOT NULL DEFAULT '{}',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (workspace_id, venue_id)
);
CREATE INDEX IF NOT EXISTS idx_booking_venue_workspace_venue
    ON protokoll_app.booking_venue_workspace(venue_id);

CREATE TRIGGER update_booking_venue_workspace_updated_at
    BEFORE UPDATE ON protokoll_app.booking_venue_workspace
    FOR EACH ROW EXECUTE FUNCTION protokoll_app.update_updated_at_column();

INSERT INTO protokoll_app.booking_venue_workspace
    (workspace_id, venue_id, status, history, notes, relevant, tag_ids)
SELECT workspace_id, id, status, history, notes, relevant, tag_ids
  FROM protokoll_app.booking_venues
 WHERE status IS NOT NULL OR history IS NOT NULL OR notes IS NOT NULL
    OR relevant = false OR cardinality(tag_ids) > 0;

GRANT ALL ON TABLE protokoll_app.booking_venue_workspace TO authenticated, service_role;
ALTER TABLE protokoll_app.booking_venue_workspace ENABLE ROW LEVEL SECURITY;

CREATE POLICY booking_venue_workspace_admin ON protokoll_app.booking_venue_workspace
    FOR ALL USING ((SELECT protokoll_app.is_workspace_admin(workspace_id)))
    WITH CHECK ((SELECT protokoll_app.is_workspace_admin(workspace_id)));
-- Members see their workspace's notes on the venues of their projects.
CREATE POLICY booking_venue_workspace_member_select ON protokoll_app.booking_venue_workspace
    FOR SELECT USING (
        (SELECT protokoll_app.is_workspace_member(workspace_id))
        AND protokoll_app.is_booking_venue_visible(venue_id)
    );

-- 2. Shared venues: admin of any workspace may read and write.
CREATE OR REPLACE FUNCTION protokoll_app.is_any_workspace_admin()
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path TO 'protokoll_app', 'public'
AS $$
  SELECT EXISTS (
    SELECT 1 FROM protokoll_app.workspace_members
    WHERE user_id = auth.uid() AND role IN ('owner', 'admin')
  );
$$;

DROP POLICY IF EXISTS booking_venues_all ON protokoll_app.booking_venues;
CREATE POLICY booking_venues_admin ON protokoll_app.booking_venues
    FOR ALL USING ((SELECT protokoll_app.is_any_workspace_admin()))
    WITH CHECK ((SELECT protokoll_app.is_any_workspace_admin()));
-- booking_venues_member_select (venues of the member's projects) stays.

-- 3. A venue is deleted for everyone, so it may only go when no gig (in any
-- workspace) plays it and no other workspace's project has it selected. SECURITY DEFINER: RLS would hide the
-- other workspaces' rows from the deleting user.
CREATE OR REPLACE FUNCTION protokoll_app.booking_venue_delete_guard()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO 'protokoll_app', 'public'
AS $$
BEGIN
    IF EXISTS (SELECT 1 FROM protokoll_app.booking_shows WHERE venue_id = OLD.id) THEN
        RAISE EXCEPTION 'Venue wird noch von Shows verwendet (auch in anderen Workspaces)'
            USING ERRCODE = 'P0409';
    END IF;
    -- The deleting admin's own projects may lose it (as before); another
    -- workspace's Auswahl may not.
    IF EXISTS (
        SELECT 1 FROM protokoll_app.booking_projects p
         WHERE NOT protokoll_app.is_workspace_admin(p.workspace_id)
           AND (OLD.id = ANY (p.selected_venues)
                OR EXISTS (SELECT 1 FROM protokoll_app.booking_project_venues pv
                            WHERE pv.project_id = p.id AND pv.venue_id = OLD.id))
    ) THEN
        RAISE EXCEPTION 'Venue ist in der Auswahl eines Projekts in einem anderen Workspace'
            USING ERRCODE = 'P0409';
    END IF;
    RETURN OLD;
END;
$$;

DROP TRIGGER IF EXISTS booking_venue_delete_guard ON protokoll_app.booking_venues;
CREATE TRIGGER booking_venue_delete_guard
    BEFORE DELETE ON protokoll_app.booking_venues
    FOR EACH ROW EXECUTE FUNCTION protokoll_app.booking_venue_delete_guard();

-- 4. Deleting a tag removes it from the overlay rows of its workspace.
CREATE OR REPLACE FUNCTION protokoll_app.booking_venue_tag_removed()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'protokoll_app', 'public'
AS $$
BEGIN
    UPDATE protokoll_app.booking_venue_workspace
       SET tag_ids = array_remove(tag_ids, OLD.id)
     WHERE workspace_id = OLD.workspace_id
       AND OLD.id = ANY (tag_ids);
    RETURN OLD;
END;
$$;

-- 5. Drop the moved columns and the workspace from the shared table.
DROP INDEX IF EXISTS protokoll_app.idx_booking_venues_workspace_id;
ALTER TABLE protokoll_app.booking_venues
    DROP COLUMN status,
    DROP COLUMN history,
    DROP COLUMN notes,
    DROP COLUMN relevant,
    DROP COLUMN tag_ids,
    DROP COLUMN workspace_id;

COMMIT;

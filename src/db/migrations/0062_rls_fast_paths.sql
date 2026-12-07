-- Migration 0062: cheaper RLS on the big Booking tables.
--
-- booking_venues (1100+ rows): the member policy's per-row
-- is_booking_venue_visible(id) ran for every row before the admin
-- policy's once-per-query check could pass it (56 of 60 ms per load). The
-- member policy now checks "admin anywhere" first, inside one OR, so admins
-- skip the per-row function.
--
-- booking_personas (5600+ rows) and booking_venue_workspace: the admin
-- check is_workspace_admin(workspace_id) ran once per row (correlated
-- subquery). It is now "workspace_id IN (the caller's admin workspaces)",
-- a set computed once per query (admin_workspace_ids / member_workspace_ids).
--
-- Same visibility as before. Applied via the Supabase Management API.

BEGIN;

CREATE OR REPLACE FUNCTION protokoll_app.admin_workspace_ids()
RETURNS SETOF UUID LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = '' AS $$
    SELECT workspace_id FROM protokoll_app.workspace_members
     WHERE user_id = auth.uid() AND role IN ('owner', 'admin');
$$;

CREATE OR REPLACE FUNCTION protokoll_app.member_workspace_ids()
RETURNS SETOF UUID LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = '' AS $$
    SELECT workspace_id FROM protokoll_app.workspace_members
     WHERE user_id = auth.uid();
$$;

REVOKE EXECUTE ON FUNCTION protokoll_app.admin_workspace_ids() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION protokoll_app.member_workspace_ids() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION protokoll_app.admin_workspace_ids() TO authenticated;
GRANT EXECUTE ON FUNCTION protokoll_app.member_workspace_ids() TO authenticated;

-- Venues: admins anywhere see every venue; others the venues of their shows.
DROP POLICY IF EXISTS booking_venues_member_select ON protokoll_app.booking_venues;
CREATE POLICY booking_venues_member_select ON protokoll_app.booking_venues
    FOR SELECT TO authenticated
    USING ((SELECT protokoll_app.is_any_workspace_admin())
           OR protokoll_app.is_booking_venue_visible(id));

-- Personas: admins of the workspace only.
DROP POLICY IF EXISTS booking_personas_admin ON protokoll_app.booking_personas;
CREATE POLICY booking_personas_admin ON protokoll_app.booking_personas
    FOR ALL TO authenticated
    USING (workspace_id IN (SELECT protokoll_app.admin_workspace_ids()))
    WITH CHECK (workspace_id IN (SELECT protokoll_app.admin_workspace_ids()));

-- Venue data per workspace: admins all of it, members the rows of venues
-- they can see (admin check first, so admins skip the per-row function).
DROP POLICY IF EXISTS booking_venue_workspace_admin ON protokoll_app.booking_venue_workspace;
CREATE POLICY booking_venue_workspace_admin ON protokoll_app.booking_venue_workspace
    FOR ALL TO authenticated
    USING (workspace_id IN (SELECT protokoll_app.admin_workspace_ids()))
    WITH CHECK (workspace_id IN (SELECT protokoll_app.admin_workspace_ids()));

DROP POLICY IF EXISTS booking_venue_workspace_member_select ON protokoll_app.booking_venue_workspace;
CREATE POLICY booking_venue_workspace_member_select ON protokoll_app.booking_venue_workspace
    FOR SELECT TO authenticated
    USING (workspace_id IN (SELECT protokoll_app.admin_workspace_ids())
           OR (workspace_id IN (SELECT protokoll_app.member_workspace_ids())
               AND protokoll_app.is_booking_venue_visible(venue_id)));

COMMIT;

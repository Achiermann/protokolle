-- Migration 0031: calendar subscription links (iCal feed of booking shows).
-- One secret token per user and workspace. Calendar apps cannot log in, so
-- the token in the URL is the credential: /api/calendar/<token> serves the
-- shows that user may see (admins: all, members: their projects). The feed
-- route reads with the service role; RLS here only lets users manage their
-- own row (show / create / rotate their link from Einstellungen).

CREATE TABLE IF NOT EXISTS protokoll_app.calendar_feeds (
    token TEXT PRIMARY KEY CHECK (token ~ '^[0-9a-f]{48}$'),
    user_id UUID NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
    workspace_id UUID NOT NULL REFERENCES protokoll_app.workspaces (id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (user_id, workspace_id)
);

ALTER TABLE protokoll_app.calendar_feeds ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS calendar_feeds_own_select ON protokoll_app.calendar_feeds;
CREATE POLICY calendar_feeds_own_select ON protokoll_app.calendar_feeds
    FOR SELECT TO authenticated
    USING (user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS calendar_feeds_own_insert ON protokoll_app.calendar_feeds;
CREATE POLICY calendar_feeds_own_insert ON protokoll_app.calendar_feeds
    FOR INSERT TO authenticated
    WITH CHECK (
        user_id = (SELECT auth.uid())
        AND EXISTS (
            SELECT 1 FROM protokoll_app.workspace_members m
            WHERE m.workspace_id = calendar_feeds.workspace_id
              AND m.user_id = (SELECT auth.uid())
        )
    );

DROP POLICY IF EXISTS calendar_feeds_own_delete ON protokoll_app.calendar_feeds;
CREATE POLICY calendar_feeds_own_delete ON protokoll_app.calendar_feeds
    FOR DELETE TO authenticated
    USING (user_id = (SELECT auth.uid()));

GRANT SELECT, INSERT, DELETE ON protokoll_app.calendar_feeds TO authenticated;
-- The feed route (/api/calendar/<token>) reads with the service role.
GRANT SELECT, INSERT, DELETE ON protokoll_app.calendar_feeds TO service_role;

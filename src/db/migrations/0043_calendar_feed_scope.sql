-- Migration 0043: per-feed scope for the calendar subscriptions.
-- scope "workspace" = only the feed's own workspace (as before),
-- scope "all" = every workspace the feed owner belongs to (shows: per
-- workspace by their role there; todos: their own ToDos everywhere).
-- Switching the scope keeps the token, so an existing subscription simply
-- changes its content on the next refresh.

ALTER TABLE protokoll_app.calendar_feeds
    ADD COLUMN IF NOT EXISTS scope TEXT NOT NULL DEFAULT 'workspace';

ALTER TABLE protokoll_app.calendar_feeds
    DROP CONSTRAINT IF EXISTS calendar_feeds_scope_check;
ALTER TABLE protokoll_app.calendar_feeds
    ADD CONSTRAINT calendar_feeds_scope_check CHECK (scope IN ('workspace', 'all'));

-- Users may change only the scope of their own feed rows.
DROP POLICY IF EXISTS calendar_feeds_own_update ON protokoll_app.calendar_feeds;
CREATE POLICY calendar_feeds_own_update ON protokoll_app.calendar_feeds
    FOR UPDATE TO authenticated
    USING (user_id = (SELECT auth.uid()))
    WITH CHECK (user_id = (SELECT auth.uid()));

GRANT UPDATE (scope) ON protokoll_app.calendar_feeds TO authenticated;

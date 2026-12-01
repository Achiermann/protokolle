-- Migration 0039: second calendar subscription per user and workspace.
-- kind "shows" = the booking shows (as before), kind "todos" = the caller's
-- own scheduled ToDos (assignee = their profile name, with a date). Each kind
-- has its own secret token, so each can be subscribed (and coloured) on its
-- own in the calendar app and rotated independently.

ALTER TABLE protokoll_app.calendar_feeds
    ADD COLUMN IF NOT EXISTS kind TEXT NOT NULL DEFAULT 'shows';

ALTER TABLE protokoll_app.calendar_feeds
    DROP CONSTRAINT IF EXISTS calendar_feeds_kind_check;
ALTER TABLE protokoll_app.calendar_feeds
    ADD CONSTRAINT calendar_feeds_kind_check CHECK (kind IN ('shows', 'todos'));

ALTER TABLE protokoll_app.calendar_feeds
    DROP CONSTRAINT IF EXISTS calendar_feeds_user_id_workspace_id_key;
ALTER TABLE protokoll_app.calendar_feeds
    DROP CONSTRAINT IF EXISTS calendar_feeds_user_workspace_kind_key;
ALTER TABLE protokoll_app.calendar_feeds
    ADD CONSTRAINT calendar_feeds_user_workspace_kind_key
        UNIQUE (user_id, workspace_id, kind);

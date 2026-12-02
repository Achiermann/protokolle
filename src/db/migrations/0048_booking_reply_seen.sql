-- Migration 0048: Dashboard › Neue Mitteilungen.
--
-- reply_seen_at — when an admin last took note of the venue's reply (opened
-- the venue's info box in Booking › Auswahl, or ticked it off on the
-- Dashboard). A reply counts as unread while reply_seen_at is null or older
-- than reply_at, so a newer reply found by mail-sync is unread again.
-- Shared by the workspace's admins (the row is per project × venue).
--
-- Applied via the Supabase MCP.

ALTER TABLE protokoll_app.booking_venue_mail
    ADD COLUMN IF NOT EXISTS reply_seen_at TIMESTAMPTZ;

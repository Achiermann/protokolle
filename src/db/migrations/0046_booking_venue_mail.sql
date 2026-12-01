-- Migration 0046: Mailout tracking per project × venue (admins only).
--
--   drafted_at  — first Mailout draft for this venue in this project; the
--                 mailbox is only searched from then on.
--   sent_at / sent_count — mails to the venue found in the Sent folder
--                 (1 → Angeschrieben, 2+ → Nachgehakt).
--   reply_*     — the latest reply found in the inbox (→ Im Kontakt); its
--                 plain text without the quoted history, for Auswahl ›
--                 Info › Letzte Antwort.
-- Separate from booking_project_venues on purpose: that table (Status,
-- Feedback) is visible to project members, mail content is not.

BEGIN;

CREATE TABLE IF NOT EXISTS protokoll_app.booking_venue_mail (
    project_id UUID NOT NULL REFERENCES protokoll_app.booking_projects(id) ON DELETE CASCADE,
    venue_id UUID NOT NULL REFERENCES protokoll_app.booking_venues(id) ON DELETE CASCADE,
    workspace_id UUID NOT NULL REFERENCES protokoll_app.workspaces(id) ON DELETE CASCADE,
    drafted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    sent_at TIMESTAMPTZ,
    sent_count INTEGER NOT NULL DEFAULT 0,
    reply_at TIMESTAMPTZ,
    reply_from TEXT,
    reply_subject TEXT,
    reply_text TEXT,
    synced_at TIMESTAMPTZ,
    PRIMARY KEY (project_id, venue_id)
);
CREATE INDEX IF NOT EXISTS idx_booking_venue_mail_workspace
    ON protokoll_app.booking_venue_mail(workspace_id);

GRANT ALL ON TABLE protokoll_app.booking_venue_mail TO authenticated, service_role;
ALTER TABLE protokoll_app.booking_venue_mail ENABLE ROW LEVEL SECURITY;

CREATE POLICY booking_venue_mail_admin ON protokoll_app.booking_venue_mail
    FOR ALL USING ((SELECT protokoll_app.is_workspace_admin(workspace_id)))
    WITH CHECK ((SELECT protokoll_app.is_workspace_admin(workspace_id)));

COMMIT;

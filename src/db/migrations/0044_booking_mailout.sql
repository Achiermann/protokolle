-- Migration 0044: Booking › Mailout.
--
--   booking_mail_templates — Mail-Vorlagen of a workspace (Sidebar › Mailout).
--                            body_html holds placeholders as {{field}} tokens
--                            (venue, kontakt, vorname, stadt, land, projekt).
--   booking_mail_accounts  — one connected mailbox per user (IMAP). The app
--                            only ever APPENDs drafts into its Drafts folder;
--                            nothing is sent. The password is encrypted by
--                            the server (AES-256-GCM) before it gets here.
--   storage bucket booking-mail-images — images placed in a template. Public,
--                            so the editor can show them; uploads go through
--                            the server (admin check) with the service role.

BEGIN;

CREATE TABLE IF NOT EXISTS protokoll_app.booking_mail_templates (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    workspace_id UUID NOT NULL REFERENCES protokoll_app.workspaces(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    subject TEXT,
    body_html TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_booking_mail_templates_workspace
    ON protokoll_app.booking_mail_templates(workspace_id);

CREATE TRIGGER update_booking_mail_templates_updated_at
    BEFORE UPDATE ON protokoll_app.booking_mail_templates
    FOR EACH ROW EXECUTE FUNCTION protokoll_app.update_updated_at_column();

GRANT ALL ON TABLE protokoll_app.booking_mail_templates TO authenticated, service_role;
ALTER TABLE protokoll_app.booking_mail_templates ENABLE ROW LEVEL SECURITY;

CREATE POLICY booking_mail_templates_admin ON protokoll_app.booking_mail_templates
    FOR ALL USING ((SELECT protokoll_app.is_workspace_admin(workspace_id)))
    WITH CHECK ((SELECT protokoll_app.is_workspace_admin(workspace_id)));

CREATE TABLE IF NOT EXISTS protokoll_app.booking_mail_accounts (
    user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    email TEXT NOT NULL,
    from_name TEXT,
    imap_host TEXT NOT NULL,
    imap_port INTEGER NOT NULL DEFAULT 993,
    imap_secure BOOLEAN NOT NULL DEFAULT TRUE,
    username TEXT NOT NULL,
    password_enc TEXT NOT NULL,
    drafts_folder TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER update_booking_mail_accounts_updated_at
    BEFORE UPDATE ON protokoll_app.booking_mail_accounts
    FOR EACH ROW EXECUTE FUNCTION protokoll_app.update_updated_at_column();

GRANT ALL ON TABLE protokoll_app.booking_mail_accounts TO authenticated, service_role;
ALTER TABLE protokoll_app.booking_mail_accounts ENABLE ROW LEVEL SECURITY;

-- Everyone sees and changes only their own mailbox connection.
CREATE POLICY booking_mail_accounts_own ON protokoll_app.booking_mail_accounts
    FOR ALL USING (user_id = (SELECT auth.uid()))
    WITH CHECK (user_id = (SELECT auth.uid()));

INSERT INTO storage.buckets (id, name, public)
VALUES ('booking-mail-images', 'booking-mail-images', TRUE)
ON CONFLICT (id) DO NOTHING;

COMMIT;

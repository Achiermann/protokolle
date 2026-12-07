-- Migration 0058: Finanzen settings per workspace.
--
-- currency — the display currency of Projektbuchhaltung › Übersicht (each
-- project has its own, finance_projects.currency, migration 0056). Display
-- only: amounts stay in CHF. A row exists once someone picked a currency;
-- no row = CHF. Admins only, like the ledger itself.
--
-- Applied via the Supabase Management API.

BEGIN;

CREATE TABLE IF NOT EXISTS protokoll_app.finance_settings (
    workspace_id UUID PRIMARY KEY
        REFERENCES protokoll_app.workspaces(id) ON DELETE CASCADE,
    currency TEXT NOT NULL DEFAULT 'CHF'
        CHECK (currency IN ('CHF', 'EUR', 'GBP', 'USD')),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT ALL ON TABLE protokoll_app.finance_settings TO anon, authenticated, service_role;
ALTER TABLE protokoll_app.finance_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS finance_settings_admin ON protokoll_app.finance_settings;
CREATE POLICY finance_settings_admin ON protokoll_app.finance_settings
    FOR ALL
    USING ((SELECT protokoll_app.is_workspace_admin(workspace_id)))
    WITH CHECK ((SELECT protokoll_app.is_workspace_admin(workspace_id)));

COMMIT;

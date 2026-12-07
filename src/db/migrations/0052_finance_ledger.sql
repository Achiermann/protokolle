-- Migration 0052: Finanzen › Projektbuchhaltung.
--
-- A simple single-entry ledger (Einnahmen-/Ausgabenjournal) per project.
--
-- finance_projects — the workspace's bookkeeping projects (independent of
-- Booking projects: a Tonträgerproduktion is no tour). opening_balance is
-- the Anfangsbestand the running Saldo / Kontostand starts from.
-- finance_entries — one row per Buchung: date, Beleg-Nr., Buchungstext,
-- Zahler / Empfänger, Kategorie, Konto, amount (always >= 0) with its
-- direction ('in' = Einnahme, 'out' = Ausgabe), Notiz.
--
-- Finanzen is admin-only, so are both tables.
--
-- Applied via the Supabase Management API.

BEGIN;

CREATE TABLE IF NOT EXISTS protokoll_app.finance_projects (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    workspace_id UUID NOT NULL REFERENCES protokoll_app.workspaces(id) ON DELETE CASCADE,
    name TEXT NOT NULL CHECK (length(trim(name)) > 0),
    opening_balance NUMERIC(12, 2) NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_finance_projects_workspace
    ON protokoll_app.finance_projects(workspace_id);

CREATE TABLE IF NOT EXISTS protokoll_app.finance_entries (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    workspace_id UUID NOT NULL REFERENCES protokoll_app.workspaces(id) ON DELETE CASCADE,
    project_id UUID NOT NULL REFERENCES protokoll_app.finance_projects(id) ON DELETE CASCADE,
    entry_date DATE NOT NULL DEFAULT CURRENT_DATE,
    receipt_no TEXT,
    description TEXT,
    counterparty TEXT,
    category TEXT,
    account TEXT,
    direction TEXT NOT NULL DEFAULT 'out' CHECK (direction IN ('in', 'out')),
    amount NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (amount >= 0),
    note TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_finance_entries_workspace
    ON protokoll_app.finance_entries(workspace_id);
CREATE INDEX IF NOT EXISTS idx_finance_entries_project
    ON protokoll_app.finance_entries(project_id, entry_date);

GRANT ALL ON TABLE protokoll_app.finance_projects TO anon, authenticated, service_role;
GRANT ALL ON TABLE protokoll_app.finance_entries TO anon, authenticated, service_role;
ALTER TABLE protokoll_app.finance_projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE protokoll_app.finance_entries ENABLE ROW LEVEL SECURITY;

CREATE POLICY finance_projects_admin ON protokoll_app.finance_projects
    FOR ALL USING ((SELECT protokoll_app.is_workspace_admin(workspace_id)))
    WITH CHECK ((SELECT protokoll_app.is_workspace_admin(workspace_id)));

CREATE POLICY finance_entries_admin ON protokoll_app.finance_entries
    FOR ALL USING ((SELECT protokoll_app.is_workspace_admin(workspace_id)))
    WITH CHECK ((SELECT protokoll_app.is_workspace_admin(workspace_id)));

COMMIT;

-- Migration 0056: Projektbuchhaltung › Währung.
--
-- currency — the currency a project's ledger is shown in. Display only:
-- every amount stays stored in CHF; the page converts at the day's rate
-- (/api/finance/rates) and converts typed-in amounts back to CHF.
--
-- Applied via the Supabase Management API.

ALTER TABLE protokoll_app.finance_projects
    ADD COLUMN IF NOT EXISTS currency TEXT NOT NULL DEFAULT 'CHF'
    CHECK (currency IN ('CHF', 'EUR', 'GBP', 'USD'));

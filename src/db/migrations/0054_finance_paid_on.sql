-- Migration 0054: Projektbuchhaltung › "Bezahlt am".
--
-- paid_on — when the money actually came in / went out. NULL = still open
-- (zugesagt / in Rechnung gestellt, aber noch nicht bezahlt), e.g. a
-- Förderbeitrag that has been promised but not yet paid out.
--
-- Applied via the Supabase Management API.

ALTER TABLE protokoll_app.finance_entries
    ADD COLUMN IF NOT EXISTS paid_on DATE;

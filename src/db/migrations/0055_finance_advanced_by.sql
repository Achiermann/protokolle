-- Migration 0055: Projektbuchhaltung › "Ausgelegt von".
--
-- advanced_by — who paid an Ausgabe out of their own pocket (Auslage), to be
-- paid back from the project. While paid_on is NULL the project still owes
-- that person the amount; paid_on = the day it was paid back.
--
-- Applied via the Supabase Management API.

ALTER TABLE protokoll_app.finance_entries
    ADD COLUMN IF NOT EXISTS advanced_by TEXT;

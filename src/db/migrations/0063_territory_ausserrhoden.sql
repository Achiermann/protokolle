-- Migration 0063: Appenzell Ausserrhoden joins the Territorien Schweiz
-- (Einstellungen › Workspace; Förderstelle Kanton Appenzell Ausserrhoden in
-- data/foerderstellen). Applied via the Supabase Management API.

ALTER TABLE protokoll_app.finance_settings
    DROP CONSTRAINT IF EXISTS finance_settings_territories_check;
ALTER TABLE protokoll_app.finance_settings
    ADD CONSTRAINT finance_settings_territories_check
    CHECK (territories <@ ARRAY['Zürich', 'Schwyz', 'Appenzell Innerrhoden',
                                'Appenzell Ausserrhoden', 'Aargau', 'Basel',
                                'Luzern']::TEXT[]);

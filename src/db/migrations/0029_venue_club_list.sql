-- Migration 0029: columns for the club list imported from the old booking
-- Excel (Clubs.xlsx). One row per club; the Excel's per-season columns
-- ("Mailverlauf Herbst 20", "Status 2019", …) are folded into `history`.
--   website        → the club's homepage (the link on the club name)
--   contact_url    → contact form / Facebook page when there is no mail
--   status         → current booking status ("Antwort ausstehend", …)
--   history        → mail history of past seasons, one "Season: text" per line
--   played_by      → "Wer hat gespielt?": bands we know that played there
--   relevant       → true = marked relevant, false = marked irrelevant
--   concert_series → "Konzertreihen" (DE clubs)
-- The existing `notes` column holds the Excel's "Feedback / Info".

ALTER TABLE protokoll_app.booking_venues
    ADD COLUMN IF NOT EXISTS website TEXT,
    ADD COLUMN IF NOT EXISTS contact_url TEXT,
    ADD COLUMN IF NOT EXISTS status TEXT,
    ADD COLUMN IF NOT EXISTS history TEXT,
    ADD COLUMN IF NOT EXISTS played_by TEXT,
    ADD COLUMN IF NOT EXISTS relevant BOOLEAN,
    ADD COLUMN IF NOT EXISTS concert_series TEXT;

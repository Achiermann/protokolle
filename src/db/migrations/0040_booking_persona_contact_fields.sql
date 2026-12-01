-- Migration 0040: columns of the Soybomb contact list ("Soybomb Kontakte
-- (Macro).xlsm") on booking_personas.
--   contact_person → Bezugskontakt: who in the band knows the person (Beda, Res, Linus)
--   relation       → Bezug: Privat / Professionell / Ohne
--   industry       → Branche (Musik, Business, Kunst/Kultur, …)
--   job_title      → Genaue Bezeichnung (Gitarrist/in, Veranstalter/in, …)
--   region         → Kanton / Bundesland
--   district       → Stadtgebiet
-- `agency` is now labelled "Agentur / Act" (Firma or the band of a musician);
-- `city` is labelled "Ort".

ALTER TABLE protokoll_app.booking_personas
    ADD COLUMN IF NOT EXISTS contact_person TEXT,
    ADD COLUMN IF NOT EXISTS relation TEXT,
    ADD COLUMN IF NOT EXISTS industry TEXT,
    ADD COLUMN IF NOT EXISTS job_title TEXT,
    ADD COLUMN IF NOT EXISTS region TEXT,
    ADD COLUMN IF NOT EXISTS district TEXT;

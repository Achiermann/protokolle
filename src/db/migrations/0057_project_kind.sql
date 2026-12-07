-- Migration 0057: Art of a timeline project.
--
-- Timeline projects (protokoll_app.projects) were all "Sonstige"; now they
-- can also be a Tonträgerproduktion or Promotion. Like Sonstige these stay
-- out of Booking (Tour / Konzertphase / Show are booking_projects). Shown in
-- the Timeline, chosen when the project is made (Timeline or Finanzen ›
-- Projektbuchhaltung › Neues Projekt).
--
-- Applied via the Supabase Management API.

ALTER TABLE protokoll_app.projects
    ADD COLUMN IF NOT EXISTS kind TEXT NOT NULL DEFAULT 'sonstige'
    CHECK (kind IN ('sonstige', 'tontraeger', 'promotion'));

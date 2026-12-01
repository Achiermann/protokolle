-- Migration 0039: Booking › Persona — the people of the old booking contact
-- lists (Booker Deutschland, Booking-Agenturen, Eurosonic, Reeperbahn 2017 /
-- 2018): bookers, agents, promoters, press.
--   agency   → Firma / Agentur the person works for
--   function → Funktion / Arbeitsbereich ("Booker", "Artist Booking / Touring")
--   country  → ISO 3166-1 alpha-2, like booking_venues.country
--   sources  → the lists the person came from; the import merges the same
--              e-mail address across lists into one row
-- Admin-only, like the venue database.
--
-- workspaces.booking_personas switches the Persona view on per workspace;
-- only Soybomb has it.

BEGIN;

ALTER TABLE protokoll_app.workspaces
    ADD COLUMN IF NOT EXISTS booking_personas BOOLEAN NOT NULL DEFAULT FALSE;
UPDATE protokoll_app.workspaces SET booking_personas = TRUE WHERE name = 'Soybomb';

CREATE TABLE IF NOT EXISTS protokoll_app.booking_personas (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    workspace_id UUID NOT NULL REFERENCES protokoll_app.workspaces(id) ON DELETE CASCADE,
    name TEXT,
    agency TEXT,
    function TEXT,
    country TEXT CHECK (country ~ '^[A-Z]{2}$'),
    city TEXT,
    website TEXT,
    email TEXT,
    phone TEXT,
    notes TEXT,
    sources TEXT[] NOT NULL DEFAULT '{}',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_booking_personas_workspace
    ON protokoll_app.booking_personas(workspace_id);

CREATE TRIGGER update_booking_personas_updated_at
    BEFORE UPDATE ON protokoll_app.booking_personas
    FOR EACH ROW EXECUTE FUNCTION protokoll_app.update_updated_at_column();

GRANT ALL ON TABLE protokoll_app.booking_personas TO anon, authenticated, service_role;
ALTER TABLE protokoll_app.booking_personas ENABLE ROW LEVEL SECURITY;

CREATE POLICY booking_personas_admin ON protokoll_app.booking_personas
    FOR ALL USING ((SELECT protokoll_app.is_workspace_admin(workspace_id)))
    WITH CHECK ((SELECT protokoll_app.is_workspace_admin(workspace_id)));

COMMIT;

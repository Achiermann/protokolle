-- Migration 0053: one set of projects for Protokolle, Booking and Finanzen.
--
-- Every Booking project and every Timeline project (Protokolle › Timeline ›
-- Sonstige) shows up in Finanzen › Projektbuchhaltung — unless it is marked
-- "Nicht in Buchhaltung" (exclude_from_ledger).
--
-- finance_projects stays the ledger's project (it holds the Buchungen and
-- the Anfangsbestand); a linked one points at its source via
-- booking_project_id / timeline_project_id. Triggers keep it in step:
--  - source created or re-included → its ledger project exists, same name
--  - source renamed               → ledger project renamed
--  - source excluded              → ledger project hidden (Buchungen kept)
--  - source deleted               → ledger project deleted if it has no
--    Buchungen; otherwise it stays as a standalone ledger project (FK set
--    null), so no bookkeeping is ever lost.
-- Finanzen-only projects (created in the Projektbuchhaltung) have no source.
--
-- Applied via the Supabase Management API.

BEGIN;

ALTER TABLE protokoll_app.booking_projects
    ADD COLUMN IF NOT EXISTS exclude_from_ledger BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE protokoll_app.projects
    ADD COLUMN IF NOT EXISTS exclude_from_ledger BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE protokoll_app.finance_projects
    ADD COLUMN IF NOT EXISTS booking_project_id UUID UNIQUE
        REFERENCES protokoll_app.booking_projects(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS timeline_project_id UUID UNIQUE
        REFERENCES protokoll_app.projects(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS hidden BOOLEAN NOT NULL DEFAULT FALSE;

-- Upsert / hide the ledger project of a Booking project.
CREATE OR REPLACE FUNCTION protokoll_app.ledger_sync_booking_project()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
    IF NEW.exclude_from_ledger THEN
        UPDATE protokoll_app.finance_projects
           SET hidden = TRUE, name = NEW.name
         WHERE booking_project_id = NEW.id;
    ELSE
        INSERT INTO protokoll_app.finance_projects
               (workspace_id, name, booking_project_id, hidden)
        VALUES (NEW.workspace_id, NEW.name, NEW.id, FALSE)
        ON CONFLICT (booking_project_id)
        DO UPDATE SET name = EXCLUDED.name, hidden = FALSE;
    END IF;
    RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION protokoll_app.ledger_sync_timeline_project()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
    IF NEW.exclude_from_ledger THEN
        UPDATE protokoll_app.finance_projects
           SET hidden = TRUE, name = NEW.name
         WHERE timeline_project_id = NEW.id;
    ELSE
        INSERT INTO protokoll_app.finance_projects
               (workspace_id, name, timeline_project_id, hidden)
        VALUES (NEW.workspace_id, NEW.name, NEW.id, FALSE)
        ON CONFLICT (timeline_project_id)
        DO UPDATE SET name = EXCLUDED.name, hidden = FALSE;
    END IF;
    RETURN NEW;
END;
$$;

-- Before the source goes: drop its ledger project if nothing was booked.
CREATE OR REPLACE FUNCTION protokoll_app.ledger_drop_empty_booking_project()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
    DELETE FROM protokoll_app.finance_projects f
     WHERE f.booking_project_id = OLD.id
       AND NOT EXISTS (SELECT 1 FROM protokoll_app.finance_entries e
                        WHERE e.project_id = f.id);
    UPDATE protokoll_app.finance_projects
       SET hidden = FALSE
     WHERE booking_project_id = OLD.id;
    RETURN OLD;
END;
$$;

CREATE OR REPLACE FUNCTION protokoll_app.ledger_drop_empty_timeline_project()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
    DELETE FROM protokoll_app.finance_projects f
     WHERE f.timeline_project_id = OLD.id
       AND NOT EXISTS (SELECT 1 FROM protokoll_app.finance_entries e
                        WHERE e.project_id = f.id);
    UPDATE protokoll_app.finance_projects
       SET hidden = FALSE
     WHERE timeline_project_id = OLD.id;
    RETURN OLD;
END;
$$;

DROP TRIGGER IF EXISTS ledger_sync ON protokoll_app.booking_projects;
CREATE TRIGGER ledger_sync
    AFTER INSERT OR UPDATE OF name, exclude_from_ledger
    ON protokoll_app.booking_projects
    FOR EACH ROW EXECUTE FUNCTION protokoll_app.ledger_sync_booking_project();

DROP TRIGGER IF EXISTS ledger_sync ON protokoll_app.projects;
CREATE TRIGGER ledger_sync
    AFTER INSERT OR UPDATE OF name, exclude_from_ledger
    ON protokoll_app.projects
    FOR EACH ROW EXECUTE FUNCTION protokoll_app.ledger_sync_timeline_project();

DROP TRIGGER IF EXISTS ledger_drop_empty ON protokoll_app.booking_projects;
CREATE TRIGGER ledger_drop_empty
    BEFORE DELETE ON protokoll_app.booking_projects
    FOR EACH ROW EXECUTE FUNCTION protokoll_app.ledger_drop_empty_booking_project();

DROP TRIGGER IF EXISTS ledger_drop_empty ON protokoll_app.projects;
CREATE TRIGGER ledger_drop_empty
    BEFORE DELETE ON protokoll_app.projects
    FOR EACH ROW EXECUTE FUNCTION protokoll_app.ledger_drop_empty_timeline_project();

REVOKE EXECUTE ON FUNCTION protokoll_app.ledger_sync_booking_project() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION protokoll_app.ledger_sync_timeline_project() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION protokoll_app.ledger_drop_empty_booking_project() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION protokoll_app.ledger_drop_empty_timeline_project() FROM PUBLIC, anon, authenticated;

-- Backfill: every existing project gets its ledger project.
INSERT INTO protokoll_app.finance_projects (workspace_id, name, booking_project_id, created_at)
SELECT b.workspace_id, b.name, b.id, b.created_at
  FROM protokoll_app.booking_projects b
 WHERE NOT EXISTS (SELECT 1 FROM protokoll_app.finance_projects f
                    WHERE f.booking_project_id = b.id);

INSERT INTO protokoll_app.finance_projects (workspace_id, name, timeline_project_id, created_at)
SELECT p.workspace_id, p.name, p.id, p.created_at
  FROM protokoll_app.projects p
 WHERE NOT EXISTS (SELECT 1 FROM protokoll_app.finance_projects f
                    WHERE f.timeline_project_id = p.id);

COMMIT;

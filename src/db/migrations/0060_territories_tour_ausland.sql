-- Migration 0060: Territorien Schweiz + Konzerttournee Ausland.
--
-- finance_settings.territories — the cantons a workspace works in
-- (Einstellungen › Workspace › Territorien Schweiz). Finanzen ›
-- Förderbereiche and Eingabefristen show only these cantons (plus the
-- nationwide Förderstellen); empty = all. Admins only, like the rest of
-- finance_settings (0058).
--
-- booking_projects.kind 'tour_ausland' — "Konzerttournee Ausland"; 'tour'
-- is now labelled "Konzerttournee Inland" (lib/projectKinds). The Art switch
-- of the Projekteinstellungen (0059) learns the new kind.
--
-- Applied via the Supabase Management API.

BEGIN;

ALTER TABLE protokoll_app.finance_settings
    ADD COLUMN IF NOT EXISTS territories TEXT[] NOT NULL DEFAULT '{}';

ALTER TABLE protokoll_app.finance_settings
    DROP CONSTRAINT IF EXISTS finance_settings_territories_check;
ALTER TABLE protokoll_app.finance_settings
    ADD CONSTRAINT finance_settings_territories_check
    CHECK (territories <@ ARRAY['Zürich', 'Schwyz', 'Appenzell Innerrhoden',
                                'Aargau', 'Basel', 'Luzern']::TEXT[]);

ALTER TABLE protokoll_app.booking_projects
    DROP CONSTRAINT IF EXISTS booking_projects_kind_check;
ALTER TABLE protokoll_app.booking_projects
    ADD CONSTRAINT booking_projects_kind_check
    CHECK (kind IN ('tour', 'tour_ausland', 'konzertphase', 'show', 'other'));

CREATE OR REPLACE FUNCTION protokoll_app.ledger_set_project_kind(
    p_project UUID,
    p_kind TEXT,
    p_start DATE DEFAULT NULL,
    p_end DATE DEFAULT NULL
)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
    fp protokoll_app.finance_projects%ROWTYPE;
    target TEXT;
    src_name TEXT;
    src_start DATE;
    src_end DATE;
    src_excluded BOOLEAN := FALSE;
    new_id UUID;
BEGIN
    SELECT * INTO fp FROM protokoll_app.finance_projects WHERE id = p_project;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Projekt nicht gefunden';
    END IF;
    IF NOT protokoll_app.is_workspace_admin(fp.workspace_id) THEN
        RAISE EXCEPTION 'Keine Berechtigung';
    END IF;

    IF p_kind IN ('tour', 'tour_ausland', 'konzertphase', 'show') THEN
        target := 'booking';
    ELSIF p_kind IN ('sonstige', 'tontraeger', 'promotion') THEN
        target := 'timeline';
    ELSE
        RAISE EXCEPTION 'Unbekannte Art';
    END IF;

    IF fp.booking_project_id IS NOT NULL THEN
        IF target = 'booking' THEN
            UPDATE protokoll_app.booking_projects
               SET kind = p_kind
             WHERE id = fp.booking_project_id;
            RETURN;
        END IF;
        IF EXISTS (SELECT 1 FROM protokoll_app.booking_shows
                    WHERE project_id = fp.booking_project_id)
           OR EXISTS (SELECT 1 FROM protokoll_app.booking_project_venues
                       WHERE project_id = fp.booking_project_id)
           OR EXISTS (SELECT 1 FROM protokoll_app.booking_venue_mail
                       WHERE project_id = fp.booking_project_id)
           OR EXISTS (SELECT 1 FROM protokoll_app.booking_projects
                       WHERE id = fp.booking_project_id
                         AND cardinality(selected_venues) > 0) THEN
            RAISE EXCEPTION 'Das Projekt hat Shows oder Venues in Booking und bleibt deshalb ein Booking-Projekt';
        END IF;
        SELECT name, start_date, end_date, exclude_from_ledger
          INTO src_name, src_start, src_end, src_excluded
          FROM protokoll_app.booking_projects
         WHERE id = fp.booking_project_id;
    ELSIF fp.timeline_project_id IS NOT NULL THEN
        IF target = 'timeline' THEN
            UPDATE protokoll_app.projects
               SET kind = p_kind
             WHERE id = fp.timeline_project_id;
            RETURN;
        END IF;
        SELECT name, start_date, end_date, exclude_from_ledger
          INTO src_name, src_start, src_end, src_excluded
          FROM protokoll_app.projects
         WHERE id = fp.timeline_project_id;
    ELSE
        src_name := fp.name;
        src_start := p_start;
        src_end := p_end;
    END IF;

    IF target = 'timeline' AND (src_start IS NULL OR src_end IS NULL) THEN
        RAISE EXCEPTION 'Für diese Art braucht das Projekt einen Zeitraum (Start und Ende)';
    END IF;
    IF src_start IS NOT NULL AND src_end IS NOT NULL AND src_end < src_start THEN
        RAISE EXCEPTION 'Ende liegt vor dem Start';
    END IF;

    -- Made excluded first, so the ledger_sync trigger doesn't create a
    -- second ledger project; the existing one is linked right after.
    IF target = 'booking' THEN
        INSERT INTO protokoll_app.booking_projects
               (workspace_id, name, kind, start_date, end_date, exclude_from_ledger)
        VALUES (fp.workspace_id, src_name, p_kind, src_start, src_end, TRUE)
        RETURNING id INTO new_id;
    ELSE
        INSERT INTO protokoll_app.projects
               (workspace_id, name, kind, start_date, end_date, exclude_from_ledger)
        VALUES (fp.workspace_id, src_name, p_kind, src_start, src_end, TRUE)
        RETURNING id INTO new_id;
    END IF;

    UPDATE protokoll_app.finance_projects
       SET booking_project_id = CASE WHEN target = 'booking' THEN new_id END,
           timeline_project_id = CASE WHEN target = 'timeline' THEN new_id END,
           name = src_name
     WHERE id = fp.id;

    -- The ledger project no longer points at the old source, so its
    -- ledger_drop_empty trigger leaves it alone.
    IF fp.booking_project_id IS NOT NULL THEN
        DELETE FROM protokoll_app.booking_projects WHERE id = fp.booking_project_id;
    ELSIF fp.timeline_project_id IS NOT NULL THEN
        DELETE FROM protokoll_app.projects WHERE id = fp.timeline_project_id;
    END IF;

    -- Back to the source's own "Nicht in Buchhaltung" (the trigger then sets
    -- the ledger project's hidden flag to match).
    IF target = 'booking' THEN
        UPDATE protokoll_app.booking_projects
           SET exclude_from_ledger = src_excluded WHERE id = new_id;
    ELSE
        UPDATE protokoll_app.projects
           SET exclude_from_ledger = src_excluded WHERE id = new_id;
    END IF;
END;
$$;

COMMIT;

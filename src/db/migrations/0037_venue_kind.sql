-- Migration 0037: venues and festivals in one table. `kind` tells them apart
-- ('venue' = club / Konzertlokal, 'festival' = Festival / Openair / Stadtfest).
-- Keeping both in booking_venues means gigs (venue_id), a project's Auswahl
-- (selected_venues), its per-venue status and the detail card all work for
-- festivals without a second set of tables.
-- Backfill: the existing entries that are festivals, by name.

ALTER TABLE protokoll_app.booking_venues
    ADD COLUMN IF NOT EXISTS kind TEXT NOT NULL DEFAULT 'venue'
        CHECK (kind IN ('venue', 'festival'));

UPDATE protokoll_app.booking_venues SET kind = 'festival'
WHERE name IN (
    -- CH
    'Arx en Ciel Openair', 'Brupbacherplatzfest', 'Cully Jazz Festival',
    'Festival Da Jazz', 'Gugus Gurte', 'Honky Tonk Festival', 'Idaplatzfest',
    'Jazzfestival Willisau', 'Lakelive', 'Landenbergfest', 'Langnau Jazz Nights',
    'Lauter Festival', 'Les Athénéens Festival', 'Montreux Jazz Festival',
    'Open Ear Festival', 'Openair am Greifensee', 'Openair Etziken',
    'Openair Safiental', 'Openair Wipkingen', 'Openair Wollishofen',
    'Paléo Festival', 'Pärkli Jam Festival', 'Quartierfest Europaallee',
    'Quellrock Openair', 'Rampe Openair', 'Rapid Festival', 'Rock am Wind',
    'Röntgenplatzfest', 'Rumort Festival', 'Schützenmatte Sommerkonzerte',
    'Sommerresidenz', 'Stäcketöri Festival', 'Stadtsommer', 'Stolze Openair',
    'Stoppelfäld Festival', 'Sur le Lac', 'Waldstock Openair', 'Weihern Openair',
    'Werdinsel Openair', 'Winterthurer Musikfestwochen',
    -- DE
    'About Pop Festival', 'Donaufest', 'Elbjazz Festival', 'Fusion Festival',
    'Jazzopen Festival', 'Parklücken Festival', 'Xjazz festival',
    -- FR
    'Cosmo Jazz Festival'
);

-- Migration 0030: `canton` becomes the first-level region of a venue in
-- every country — Kanton (CH), Bundesland (DE/AT), Landesteil (GB), Provinz
-- (NL), Region (BE/CZ/FR/IT), Autonome Gemeinschaft (ES), Kanton (LU).
-- CH keeps its two-letter abbreviations; other countries use the German
-- name (see VENUE_REGIONS in src/lib/bookingFields.js). The column keeps its
-- name because existing code reads it.
-- Also: fills the region from the city for every non-Swiss venue, fixes city
-- typos from the old Excel, and moves Dornbirn (filed under DE) to Austria.

BEGIN;

-- Drop the CH-only check (two uppercase letters).
DO $$
DECLARE c record;
BEGIN
    FOR c IN
        SELECT conname FROM pg_constraint
        WHERE conrelid = 'protokoll_app.booking_venues'::regclass
          AND contype = 'c'
          AND pg_get_constraintdef(oid) ILIKE '%canton%'
    LOOP
        EXECUTE format('ALTER TABLE protokoll_app.booking_venues DROP CONSTRAINT %I', c.conname);
    END LOOP;
END $$;

COMMENT ON COLUMN protokoll_app.booking_venues.canton IS
    'First-level region (Kanton, Bundesland, …). CH: two-letter code; others: German name.';

-- City typos / missing cities from the Excel import.
UPDATE protokoll_app.booking_venues SET city = x.fixed
FROM (VALUES
    ('Suttgart', 'Stuttgart'), ('Brimingham', 'Birmingham'),
    ('Edingburgh', 'Edinburgh'), ('Northhampton', 'Northampton'),
    ('Mörs', 'Moers'), ('Rüsselheim am Main', 'Rüsselsheim am Main'),
    ('Lübenau', 'Lübbenau'), ('Halle', 'Halle (Saale)'),
    ('Bruxelles', 'Brüssel'), ('Luxembourg', 'Luxemburg')
) AS x(city, fixed)
WHERE booking_venues.city = x.city;

UPDATE protokoll_app.booking_venues SET city = 'Bristol'
WHERE country = 'GB' AND city IS NULL AND name IN ('Coronation Tap', 'No. 1 Harbourside');
UPDATE protokoll_app.booking_venues SET city = 'Southampton'
WHERE country = 'GB' AND city IS NULL AND name = 'The Joiners Arms';

-- Dornbirn is in Vorarlberg, Austria.
UPDATE protokoll_app.booking_venues SET country = 'AT'
WHERE country = 'DE' AND city = 'Dornbirn';

-- Region by city.
UPDATE protokoll_app.booking_venues v SET canton = x.region
FROM (VALUES
    -- AT
    ('AT', 'Bad Waltersdorf', 'Steiermark'), ('AT', 'Graz', 'Steiermark'),
    ('AT', 'Pöllau', 'Steiermark'), ('AT', 'Innsbruck', 'Tirol'),
    ('AT', 'Klagenfurt', 'Kärnten'), ('AT', 'Linz', 'Oberösterreich'),
    ('AT', 'Lustenau', 'Vorarlberg'), ('AT', 'Dornbirn', 'Vorarlberg'),
    ('AT', 'Salzburg', 'Salzburg'), ('AT', 'Schrems', 'Niederösterreich'),
    ('AT', 'Weiden', 'Burgenland'), ('AT', 'Wien', 'Wien'),
    -- BE
    ('BE', 'Antwerpen', 'Flandern'), ('BE', 'Brüssel', 'Brüssel-Hauptstadt'),
    -- CZ
    ('CZ', 'Prag', 'Prag'), ('CZ', 'Znojmo', 'Südmähren'),
    -- ES
    ('ES', 'Cádiz', 'Andalusien'),
    -- FR
    ('FR', 'Annecy', 'Auvergne-Rhône-Alpes'), ('FR', 'Chamonix', 'Auvergne-Rhône-Alpes'),
    ('FR', 'Lyon', 'Auvergne-Rhône-Alpes'), ('FR', 'Blois', 'Centre-Val de Loire'),
    ('FR', 'Hyères', 'Provence-Alpes-Côte d''Azur'), ('FR', 'Le Havre', 'Normandie'),
    ('FR', 'Metz', 'Grand Est'), ('FR', 'Saargemünd', 'Grand Est'),
    ('FR', 'Strasbourg', 'Grand Est'), ('FR', 'Paris', 'Île-de-France'),
    -- IT
    ('IT', 'Rom', 'Latium'), ('IT', 'Turin', 'Piemont'), ('IT', 'Venedig', 'Venetien'),
    -- LU
    ('LU', 'Luxemburg', 'Luxemburg'),
    -- NL
    ('NL', 'Amsterdam', 'Nordholland'), ('NL', 'Den Haag', 'Südholland'),
    ('NL', 'Groningen', 'Groningen'), ('NL', 'Utrecht', 'Utrecht'),
    -- GB
    ('GB', 'Aberdeen', 'Schottland'), ('GB', 'Edinburgh', 'Schottland'),
    ('GB', 'Glasgow', 'Schottland'), ('GB', 'Kinross', 'Schottland'),
    ('GB', 'Cardiff', 'Wales'),
    ('GB', 'Bath', 'England'), ('GB', 'Birmingham', 'England'), ('GB', 'Bridgwater', 'England'),
    ('GB', 'Brighton', 'England'), ('GB', 'Bristol', 'England'), ('GB', 'Brixton', 'England'),
    ('GB', 'Burston', 'England'), ('GB', 'Buxton', 'England'), ('GB', 'Cambridge', 'England'),
    ('GB', 'Coventry', 'England'), ('GB', 'Deptford', 'England'), ('GB', 'Dorset', 'England'),
    ('GB', 'Egremont', 'England'), ('GB', 'Harpenden', 'England'), ('GB', 'Huddersfield', 'England'),
    ('GB', 'Kingston', 'England'), ('GB', 'Leamington', 'England'), ('GB', 'Leeds', 'England'),
    ('GB', 'Leicester', 'England'), ('GB', 'Liverpool', 'England'), ('GB', 'London', 'England'),
    ('GB', 'Macclesfield', 'England'), ('GB', 'Manchester', 'England'), ('GB', 'Newcastle', 'England'),
    ('GB', 'Northampton', 'England'), ('GB', 'Norwich', 'England'), ('GB', 'Oxford', 'England'),
    ('GB', 'Reading', 'England'), ('GB', 'Salford', 'England'), ('GB', 'Sheffield', 'England'),
    ('GB', 'Southampton', 'England'), ('GB', 'Stoke', 'England'), ('GB', 'Stoke On Trent', 'England'),
    ('GB', 'Stroud', 'England'), ('GB', 'Wakefield', 'England'), ('GB', 'Winchester', 'England'),
    ('GB', 'Wolverhampton', 'England'),
    -- DE
    ('DE', 'Aachen', 'Nordrhein-Westfalen'), ('DE', 'Bielefeld', 'Nordrhein-Westfalen'),
    ('DE', 'Bochum', 'Nordrhein-Westfalen'), ('DE', 'Brühl', 'Nordrhein-Westfalen'),
    ('DE', 'Dortmund', 'Nordrhein-Westfalen'), ('DE', 'Duisburg', 'Nordrhein-Westfalen'),
    ('DE', 'Düsseldorf', 'Nordrhein-Westfalen'), ('DE', 'Essen', 'Nordrhein-Westfalen'),
    ('DE', 'Haldern', 'Nordrhein-Westfalen'), ('DE', 'Köln', 'Nordrhein-Westfalen'),
    ('DE', 'Langenberg', 'Nordrhein-Westfalen'), ('DE', 'Moers', 'Nordrhein-Westfalen'),
    ('DE', 'Münster', 'Nordrhein-Westfalen'), ('DE', 'Oberhausen', 'Nordrhein-Westfalen'),
    ('DE', 'Werne', 'Nordrhein-Westfalen'), ('DE', 'Wesel', 'Nordrhein-Westfalen'),
    ('DE', 'Wuppertal', 'Nordrhein-Westfalen'),
    ('DE', 'Altenmarkt', 'Bayern'), ('DE', 'Altötting', 'Bayern'), ('DE', 'Augsburg', 'Bayern'),
    ('DE', 'Bamberg', 'Bayern'), ('DE', 'Bayreuth', 'Bayern'), ('DE', 'Coburg', 'Bayern'),
    ('DE', 'Erlangen', 'Bayern'), ('DE', 'München', 'Bayern'), ('DE', 'Nürnberg', 'Bayern'),
    ('DE', 'Passau', 'Bayern'), ('DE', 'Regensburg', 'Bayern'), ('DE', 'Rosenheim', 'Bayern'),
    ('DE', 'Töging am Inn', 'Bayern'), ('DE', 'Viechtach', 'Bayern'), ('DE', 'Würzburg', 'Bayern'),
    ('DE', 'Crailsheim', 'Baden-Württemberg'), ('DE', 'Esslingen', 'Baden-Württemberg'),
    ('DE', 'Freiburg', 'Baden-Württemberg'), ('DE', 'Friedrichshafen', 'Baden-Württemberg'),
    ('DE', 'Heidelberg', 'Baden-Württemberg'), ('DE', 'Karlsruhe', 'Baden-Württemberg'),
    ('DE', 'Konstanz', 'Baden-Württemberg'), ('DE', 'Lörrach', 'Baden-Württemberg'),
    ('DE', 'Ludwigsburg', 'Baden-Württemberg'), ('DE', 'Mannheim', 'Baden-Württemberg'),
    ('DE', 'Pforzheim', 'Baden-Württemberg'), ('DE', 'Reutlingen', 'Baden-Württemberg'),
    ('DE', 'Schorndorf', 'Baden-Württemberg'), ('DE', 'Stuttgart', 'Baden-Württemberg'),
    ('DE', 'Tübingen', 'Baden-Württemberg'), ('DE', 'Ulm', 'Baden-Württemberg'),
    ('DE', 'Waldshut', 'Baden-Württemberg'), ('DE', 'Weinheim', 'Baden-Württemberg'),
    ('DE', 'Bad Homburg', 'Hessen'), ('DE', 'Darmstadt', 'Hessen'), ('DE', 'Frankfurt', 'Hessen'),
    ('DE', 'Frankfurt am Main', 'Hessen'), ('DE', 'Fulda', 'Hessen'), ('DE', 'Giessen', 'Hessen'),
    ('DE', 'Kassel', 'Hessen'), ('DE', 'Marburg', 'Hessen'), ('DE', 'Offenbach', 'Hessen'),
    ('DE', 'Rüsselsheim am Main', 'Hessen'), ('DE', 'Wiesbaden', 'Hessen'),
    ('DE', 'Braunschweig', 'Niedersachsen'), ('DE', 'Celle', 'Niedersachsen'),
    ('DE', 'Göttingen', 'Niedersachsen'), ('DE', 'Hameln', 'Niedersachsen'),
    ('DE', 'Hannover', 'Niedersachsen'), ('DE', 'Hildesheim', 'Niedersachsen'),
    ('DE', 'Lüneburg', 'Niedersachsen'), ('DE', 'Nordenham', 'Niedersachsen'),
    ('DE', 'Oldenburg', 'Niedersachsen'), ('DE', 'Osnabrück', 'Niedersachsen'),
    ('DE', 'Wolfsburg', 'Niedersachsen'),
    ('DE', 'Annaberg', 'Sachsen'), ('DE', 'Chemnitz', 'Sachsen'), ('DE', 'Döbeln', 'Sachsen'),
    ('DE', 'Dresden', 'Sachsen'), ('DE', 'Görlitz', 'Sachsen'), ('DE', 'Leipzig', 'Sachsen'),
    ('DE', 'Halle (Saale)', 'Sachsen-Anhalt'), ('DE', 'Magdeburg', 'Sachsen-Anhalt'),
    ('DE', 'Salzwedel', 'Sachsen-Anhalt'),
    ('DE', 'Erfurt', 'Thüringen'), ('DE', 'Gera', 'Thüringen'), ('DE', 'Ilmenau', 'Thüringen'),
    ('DE', 'Jena', 'Thüringen'), ('DE', 'Nordhausen', 'Thüringen'), ('DE', 'Weimar', 'Thüringen'),
    ('DE', 'Cottbus', 'Brandenburg'), ('DE', 'Lübbenau', 'Brandenburg'), ('DE', 'Potsdam', 'Brandenburg'),
    ('DE', 'Greifswald', 'Mecklenburg-Vorpommern'), ('DE', 'Lärz', 'Mecklenburg-Vorpommern'),
    ('DE', 'Rostock', 'Mecklenburg-Vorpommern'), ('DE', 'Schwerin', 'Mecklenburg-Vorpommern'),
    ('DE', 'Stralsund', 'Mecklenburg-Vorpommern'),
    ('DE', 'Flensburg', 'Schleswig-Holstein'), ('DE', 'Kiel', 'Schleswig-Holstein'),
    ('DE', 'Lübeck', 'Schleswig-Holstein'), ('DE', 'Neumünster', 'Schleswig-Holstein'),
    ('DE', 'Mainz', 'Rheinland-Pfalz'), ('DE', 'Trier', 'Rheinland-Pfalz'),
    ('DE', 'Saarbrücken', 'Saarland'),
    ('DE', 'Berlin', 'Berlin'), ('DE', 'Hamburg', 'Hamburg'),
    ('DE', 'Bremen', 'Bremen'), ('DE', 'Bremerhaven', 'Bremen')
) AS x(country, city, region)
WHERE v.country = x.country AND v.city = x.city AND v.canton IS NULL;

COMMIT;

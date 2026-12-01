-- Migration 0042: Personas — fill Region ("Kanton / BL") and Land from the
-- Ort where they were missing, and fix rows whose Land contradicts Ort and
-- Region (German cities filed under CH, Luzern filed under LU = Luxemburg).

BEGIN;

-- Region (and Land, where empty) from the Ort.
UPDATE protokoll_app.booking_personas SET region = 'Steiermark' WHERE city = 'Graz' AND country = 'AT' AND (region IS NULL OR region = ''); -- 1
UPDATE protokoll_app.booking_personas SET region = 'Tirol' WHERE city = 'Innsbruck' AND country = 'AT' AND (region IS NULL OR region = ''); -- 1
UPDATE protokoll_app.booking_personas SET region = 'Wien' WHERE city = 'Wien' AND country = 'AT' AND (region IS NULL OR region = ''); -- 4
UPDATE protokoll_app.booking_personas SET region = 'Flandern' WHERE city = 'Brügge' AND country = 'BE' AND (region IS NULL OR region = ''); -- 2
UPDATE protokoll_app.booking_personas SET region = 'Flandern' WHERE city = 'Hasselt' AND country = 'BE' AND (region IS NULL OR region = ''); -- 1
UPDATE protokoll_app.booking_personas SET region = 'Wallonien' WHERE city = 'Lüttich' AND country = 'BE' AND (region IS NULL OR region = ''); -- 2
UPDATE protokoll_app.booking_personas SET region = 'Rio de Janeiro', country = 'BR' WHERE city = 'Rio De Janeiro' AND country IS NULL AND (region IS NULL OR region = ''); -- 1
UPDATE protokoll_app.booking_personas SET region = 'British Columbia' WHERE city = 'Vancouver' AND country = 'CA' AND (region IS NULL OR region = ''); -- 1
UPDATE protokoll_app.booking_personas SET region = 'Aargau' WHERE city = 'Baden' AND country = 'CH' AND (region IS NULL OR region = ''); -- 1
UPDATE protokoll_app.booking_personas SET region = 'Bern' WHERE city = 'Bern' AND country = 'CH' AND (region IS NULL OR region = ''); -- 1
UPDATE protokoll_app.booking_personas SET region = 'Schwyz' WHERE city = 'Brunnen' AND country = 'CH' AND (region IS NULL OR region = ''); -- 1
UPDATE protokoll_app.booking_personas SET region = 'Genf' WHERE city = 'Genf' AND country = 'CH' AND (region IS NULL OR region = ''); -- 2
UPDATE protokoll_app.booking_personas SET region = 'Zürich' WHERE city = 'Zürich' AND country = 'CH' AND (region IS NULL OR region = ''); -- 3
UPDATE protokoll_app.booking_personas SET region = 'Nordrhein-Westfalen', country = 'DE' WHERE city = 'Aachen' AND country IS NULL AND (region IS NULL OR region = ''); -- 1
UPDATE protokoll_app.booking_personas SET region = 'Berlin' WHERE city = 'Berlin' AND country = 'DE' AND (region IS NULL OR region = ''); -- 39
UPDATE protokoll_app.booking_personas SET region = 'Nordrhein-Westfalen' WHERE city = 'Bielefeld' AND country = 'DE' AND (region IS NULL OR region = ''); -- 1
UPDATE protokoll_app.booking_personas SET region = 'Sachsen' WHERE city = 'Dresden' AND country = 'DE' AND (region IS NULL OR region = ''); -- 1
UPDATE protokoll_app.booking_personas SET region = 'Nordrhein-Westfalen' WHERE city = 'Düsseldorf' AND country = 'DE' AND (region IS NULL OR region = ''); -- 1
UPDATE protokoll_app.booking_personas SET region = 'Bayern' WHERE city = 'Egenhofen' AND country = 'DE' AND (region IS NULL OR region = ''); -- 1
UPDATE protokoll_app.booking_personas SET region = 'Hessen' WHERE city = 'Frankfurt am Main' AND country = 'DE' AND (region IS NULL OR region = ''); -- 8
UPDATE protokoll_app.booking_personas SET region = 'Baden-Württemberg' WHERE city = 'Freiburg' AND country = 'DE' AND (region IS NULL OR region = ''); -- 1
UPDATE protokoll_app.booking_personas SET region = 'Hamburg' WHERE city = 'Hamburg' AND country = 'DE' AND (region IS NULL OR region = ''); -- 17
UPDATE protokoll_app.booking_personas SET region = 'Niedersachsen' WHERE city = 'Hannover' AND country = 'DE' AND (region IS NULL OR region = ''); -- 1
UPDATE protokoll_app.booking_personas SET region = 'Nordrhein-Westfalen' WHERE city = 'Hürth (bei Köln)' AND country = 'DE' AND (region IS NULL OR region = ''); -- 2
UPDATE protokoll_app.booking_personas SET region = 'Nordrhein-Westfalen' WHERE city = 'Köln' AND country = 'DE' AND (region IS NULL OR region = ''); -- 6
UPDATE protokoll_app.booking_personas SET region = 'Sachsen' WHERE city = 'Leipzig' AND country = 'DE' AND (region IS NULL OR region = ''); -- 1
UPDATE protokoll_app.booking_personas SET region = 'Niedersachsen' WHERE city = 'Lüneburg' AND country = 'DE' AND (region IS NULL OR region = ''); -- 3
UPDATE protokoll_app.booking_personas SET region = 'Baden-Württemberg' WHERE city = 'Mannheim' AND country = 'DE' AND (region IS NULL OR region = ''); -- 1
UPDATE protokoll_app.booking_personas SET region = 'Baden-Württemberg' WHERE city = 'Mengen' AND country = 'DE' AND (region IS NULL OR region = ''); -- 6
UPDATE protokoll_app.booking_personas SET region = 'Bayern' WHERE city = 'München' AND country = 'DE' AND (region IS NULL OR region = ''); -- 14
UPDATE protokoll_app.booking_personas SET region = 'Nordrhein-Westfalen' WHERE city = 'Münster' AND country = 'DE' AND (region IS NULL OR region = ''); -- 6
UPDATE protokoll_app.booking_personas SET region = 'Nordrhein-Westfalen' WHERE city = 'Siegen' AND country = 'DE' AND (region IS NULL OR region = ''); -- 1
UPDATE protokoll_app.booking_personas SET region = 'Baden-Württemberg' WHERE city = 'Stuttgart' AND country = 'DE' AND (region IS NULL OR region = ''); -- 3
UPDATE protokoll_app.booking_personas SET region = 'Hovedstaden' WHERE city = 'Kopenhagen' AND country = 'DK' AND (region IS NULL OR region = ''); -- 1
UPDATE protokoll_app.booking_personas SET region = 'Harjumaa', country = 'EE' WHERE city = 'Tallinn' AND country IS NULL AND (region IS NULL OR region = ''); -- 1
UPDATE protokoll_app.booking_personas SET region = 'Katalonien' WHERE city = 'Barcelona' AND country = 'ES' AND (region IS NULL OR region = ''); -- 2
UPDATE protokoll_app.booking_personas SET region = 'Grand Est' WHERE city = 'Nancy' AND country = 'FR' AND (region IS NULL OR region = ''); -- 1
UPDATE protokoll_app.booking_personas SET region = 'England' WHERE city = 'Brighton' AND country = 'GB' AND (region IS NULL OR region = ''); -- 1
UPDATE protokoll_app.booking_personas SET region = 'England' WHERE city = 'Leeds' AND country = 'GB' AND (region IS NULL OR region = ''); -- 5
UPDATE protokoll_app.booking_personas SET region = 'England' WHERE city = 'London' AND country = 'GB' AND (region IS NULL OR region = ''); -- 10
UPDATE protokoll_app.booking_personas SET region = 'England' WHERE city = 'Manchester' AND country = 'GB' AND (region IS NULL OR region = ''); -- 1
UPDATE protokoll_app.booking_personas SET region = 'England' WHERE city = 'Northampton' AND country = 'GB' AND (region IS NULL OR region = ''); -- 1
UPDATE protokoll_app.booking_personas SET region = 'England' WHERE city = 'Sheffield' AND country = 'GB' AND (region IS NULL OR region = ''); -- 4
UPDATE protokoll_app.booking_personas SET region = 'Budapest', country = 'HU' WHERE city = 'Budapest' AND country IS NULL AND (region IS NULL OR region = ''); -- 1
UPDATE protokoll_app.booking_personas SET region = 'Budapest' WHERE city = 'Budapest' AND country = 'HU' AND (region IS NULL OR region = ''); -- 1
UPDATE protokoll_app.booking_personas SET region = 'Osaka' WHERE city = 'Osaka' AND country = 'JP' AND (region IS NULL OR region = ''); -- 1
UPDATE protokoll_app.booking_personas SET region = 'Limburg' WHERE city = 'Maastricht' AND country = 'NL' AND (region IS NULL OR region = ''); -- 2
UPDATE protokoll_app.booking_personas SET region = 'Südholland' WHERE city = 'Rotterdam' AND country = 'NL' AND (region IS NULL OR region = ''); -- 5
UPDATE protokoll_app.booking_personas SET region = 'Nordbrabant' WHERE city = 'Uden' AND country = 'NL' AND (region IS NULL OR region = ''); -- 3
UPDATE protokoll_app.booking_personas SET region = 'Limburg' WHERE city = 'Weert' AND country = 'NL' AND (region IS NULL OR region = ''); -- 1
UPDATE protokoll_app.booking_personas SET region = 'Vestfold' WHERE city = 'Tønsberg' AND country = 'NO' AND (region IS NULL OR region = ''); -- 2
UPDATE protokoll_app.booking_personas SET region = 'Masowien' WHERE city = 'Warschau' AND country = 'PL' AND (region IS NULL OR region = ''); -- 1
UPDATE protokoll_app.booking_personas SET region = 'Belgrad', country = 'RS' WHERE city = 'Novi Beograd' AND country IS NULL AND (region IS NULL OR region = ''); -- 1
UPDATE protokoll_app.booking_personas SET region = 'Moskau' WHERE city = 'Moskau' AND country = 'RU' AND (region IS NULL OR region = ''); -- 1
UPDATE protokoll_app.booking_personas SET region = 'Baschkortostan', country = 'RU' WHERE city = 'Ufa' AND country IS NULL AND (region IS NULL OR region = ''); -- 1

-- Land that contradicts Ort + Region.
UPDATE protokoll_app.booking_personas SET country = 'DE' WHERE country = 'CH' AND (city, region) IN (('Freiburg', 'Baden-Württemberg'), ('Viechtach', 'Bayern'), ('Berlin', 'Berlin'), ('Köln', 'Nordrhein-Westfalen'));
UPDATE protokoll_app.booking_personas SET country = 'CH' WHERE country = 'LU' AND city = 'Luzern' AND region = 'Luzern';

-- Region typos / a city entered as region.
UPDATE protokoll_app.booking_personas SET region = 'Aargau' WHERE region = 'Argau';
UPDATE protokoll_app.booking_personas SET region = 'Baden-Württemberg' WHERE country = 'DE' AND region = 'Stuttgart';

COMMIT;

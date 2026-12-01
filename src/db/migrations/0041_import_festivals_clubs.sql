-- Migration 0041: import of public/Festivals_und_Clubs.xlsx (80 festivals,
-- 240 clubs with the bands that played there). 104 entries already existed
-- (matched by name + city): their "Wer hat gespielt?" gets the missing bands
-- appended, an empty region/city is filled, and BScene / Les Georges / Elite
-- become festivals. The other 216 are inserted with country and region.

BEGIN;

-- Existing venues: append missing bands, fill empty fields.
UPDATE protokoll_app.booking_venues SET played_by = 'Ikan Hyu, Long Tall Jefferson', kind = 'festival' WHERE id = '6e3ed094-ff85-461d-ab0f-5855249851d9'; -- BScene
UPDATE protokoll_app.booking_venues SET played_by = 'District Five' WHERE id = '0b495a15-432f-4166-9908-4c2b90e3c488'; -- Cully Jazz Festival
UPDATE protokoll_app.booking_venues SET played_by = 'Ikan Hyu', kind = 'festival' WHERE id = 'd0ca3ea4-6c13-4896-8b59-198314387459'; -- Elite
UPDATE protokoll_app.booking_venues SET played_by = 'One Sentence. Supervisor', kind = 'festival' WHERE id = 'f846914a-b516-46ac-aaef-2d35dc2bcb16'; -- Les Georges
UPDATE protokoll_app.booking_venues SET played_by = 'Siselabonga' WHERE id = 'd1a7df17-722d-46aa-83a4-ea8873d48675'; -- Montreux Jazz Festival
UPDATE protokoll_app.booking_venues SET played_by = 'Ikan Hyu' WHERE id = '184634dc-75e9-421e-8eaf-b98495b165dc'; -- Openair Wipkingen
UPDATE protokoll_app.booking_venues SET played_by = 'Ikan Hyu' WHERE id = '136d38f3-9d3e-4cc9-bb56-27280102ef52'; -- Quellrock Openair
UPDATE protokoll_app.booking_venues SET played_by = 'Ikan Hyu' WHERE id = '30eb883d-8d7d-4b61-b91c-0104aa3bb8b9'; -- Röntgenplatzfest
UPDATE protokoll_app.booking_venues SET played_by = 'Mord Fuzztang' WHERE id = '701e2670-e32d-4920-bf9e-2337591a057b'; -- Stolze Openair
UPDATE protokoll_app.booking_venues SET played_by = 'Ikan Hyu', city = 'Zäziwil', canton = 'BE' WHERE id = '3a23bd04-05ed-443c-892c-977a401beaa6'; -- Stäcketöri Festival
UPDATE protokoll_app.booking_venues SET played_by = 'Obliecht', city = 'Steinhausen', canton = 'ZG' WHERE id = '617f5af0-dbb2-4bee-81cf-c819de5a3152'; -- Waldstock Openair
UPDATE protokoll_app.booking_venues SET played_by = 'Fiona Fiasco' WHERE id = '5f5d9569-2809-4677-92de-91d99279b438'; -- Winterthurer Musikfestwochen
UPDATE protokoll_app.booking_venues SET played_by = 'Ikan Hyu, Siselabonga' WHERE id = '43ee7563-63a3-4c50-bdbd-f64201a779c5'; -- Albani
UPDATE protokoll_app.booking_venues SET played_by = 'Dagobert, Long Tall Jefferson' WHERE id = '5cc61693-6779-455c-a077-fd1a7cb7ffca'; -- Altes Wettbüro
UPDATE protokoll_app.booking_venues SET played_by = 'Ikan Hyu' WHERE id = 'd707ffa8-efb9-4559-9231-092795849666'; -- Asta Kneipe
UPDATE protokoll_app.booking_venues SET played_by = 'District Five, Fiona Fiasco, Obliecht, One Sentence. Supervisor' WHERE id = '63c03c5b-89f4-4c02-b899-328c5ec9d070'; -- Bad Bonn
UPDATE protokoll_app.booking_venues SET played_by = 'Ikan Hyu' WHERE id = '6d00e175-285e-4db2-9ede-87e0eb6ccc9e'; -- Badehaus
UPDATE protokoll_app.booking_venues SET played_by = 'Omni Selassi' WHERE id = '158bd0fc-2e6d-4f5c-965a-10834929f43e'; -- Bloc Bar
UPDATE protokoll_app.booking_venues SET played_by = 'District Five, Long Tall Jefferson, One Sentence. Supervisor' WHERE id = '903fa4c1-043a-410c-94e0-c929c7b42e0d'; -- Bogen F
UPDATE protokoll_app.booking_venues SET played_by = 'Ikan Hyu, Jon Hood, Long Tall Jefferson, One Sentence. Supervisor' WHERE id = '9a17966c-0aee-4786-a0cb-0390cd47ba66'; -- Mokka
UPDATE protokoll_app.booking_venues SET played_by = 'Rikas, Ikan Hyu' WHERE id = '839594db-cec9-4550-850d-04ab5d48fb2b'; -- Café Wagner
UPDATE protokoll_app.booking_venues SET played_by = 'Black Seah Dahu, Ikan Hyu' WHERE id = '303bd417-3bc9-43cf-864f-ad960cc2bfc0'; -- Carini Saal
UPDATE protokoll_app.booking_venues SET played_by = 'Ikan Hyu' WHERE id = '168146bc-11ae-4b87-883b-27462a3d3366'; -- Chelsea
UPDATE protokoll_app.booking_venues SET played_by = 'Leanna, Ikan Hyu' WHERE id = 'd3aa984a-51ee-440c-ac91-832eb94e9e5f'; -- ClubCann
UPDATE protokoll_app.booking_venues SET played_by = 'District Five' WHERE id = '7ebf2ea9-85b2-4ed1-a7cc-d847de8b9235'; -- Cuadro 22
UPDATE protokoll_app.booking_venues SET played_by = 'Evelinn Trouble' WHERE id = '45de9a53-9c79-49c4-8701-053ba286f810'; -- Dachstock
UPDATE protokoll_app.booking_venues SET played_by = 'Blind Butcher, Ikan Hyu' WHERE id = '01856d43-e268-4ffc-b2e6-ffdcd798bb16'; -- De Gudde Wellen
UPDATE protokoll_app.booking_venues SET played_by = 'Lion Sphere, Long Tall Jefferson' WHERE id = 'd2e4c320-76dd-4d5e-8257-c53a02c3a918'; -- Wohngemeinschaft
UPDATE protokoll_app.booking_venues SET played_by = 'Fiona Fiasco' WHERE id = '0960bb1c-69e7-4071-8ead-5bc68128243f'; -- Dynamo
UPDATE protokoll_app.booking_venues SET played_by = 'Blond, Long Tall Jefferson' WHERE id = 'ae90dc08-61a5-4561-a828-a2adb57225f6'; -- E-Werk
UPDATE protokoll_app.booking_venues SET played_by = 'Omni Selassi' WHERE id = '5e342ba9-24aa-4074-9893-d2bc3e6d96f9'; -- Ebullition
UPDATE protokoll_app.booking_venues SET played_by = 'Long Tall Jefferson' WHERE id = 'a0325bf3-576f-46ee-8139-973fa96ae61f'; -- Eisenwerk
UPDATE protokoll_app.booking_venues SET played_by = 'Long Tall Jefferson' WHERE id = '3fa42eb5-b3d6-4493-9e6b-e9ebf8b5a6ad'; -- Fat Cat
UPDATE protokoll_app.booking_venues SET played_by = 'District Five, Siselabonga' WHERE id = 'd5586b1e-060a-4d1f-b5f4-3ef62ef30aa3'; -- Fri-Son
UPDATE protokoll_app.booking_venues SET played_by = 'Ikan Hyu' WHERE id = '7f282b28-8451-4717-bb0a-ae61d11ff3bd'; -- Gannet
UPDATE protokoll_app.booking_venues SET played_by = 'Ikan Hyu' WHERE id = 'a8eaf61c-fdcd-4af0-8e2e-58176b51e8aa'; -- Gaskessel
UPDATE protokoll_app.booking_venues SET played_by = 'Evelinn Trouble, Ikan Hyu' WHERE id = '2d2a30b1-1d67-4ce8-90d9-898a874a1297'; -- Grabenhalle
UPDATE protokoll_app.booking_venues SET played_by = 'Siselabonga' WHERE id = '67032ce7-3f07-4e44-9a2e-46a866d37759'; -- Gugus Gurte
UPDATE protokoll_app.booking_venues SET played_by = 'Faber, Fiona Fiasco' WHERE id = '4c778d34-9e48-4e6a-adc1-442cb7057b8b'; -- Pop Bar
UPDATE protokoll_app.booking_venues SET played_by = 'Siselabonga' WHERE id = 'b3980cdc-c414-4bdd-a966-4f4ad8b4db5a'; -- Heitere Fahne
UPDATE protokoll_app.booking_venues SET played_by = 'District Five, Jon Hood, Long Tall Jefferson, Mord Fuzztang, Obliecht' WHERE id = '6c92fe37-1639-448e-9424-d217cd1f06a9'; -- Helsinki
UPDATE protokoll_app.booking_venues SET played_by = 'Black Sea Dahu, Long Tall Jefferson' WHERE id = 'a67b6985-5af8-466e-aae2-f0051f73a2c2'; -- Heppel und Ettlich
UPDATE protokoll_app.booking_venues SET played_by = 'Evelinn Trouble, Mord Fuzztang' WHERE id = 'a1124052-8266-4caf-8985-4b4ef2171299'; -- Humbug
UPDATE protokoll_app.booking_venues SET played_by = 'Chuckamuck, Long Tall Jefferson' WHERE id = '2eb95c35-f773-4c02-87d7-3653d7b9e56d'; -- Tanzcafe Ilses Erika
UPDATE protokoll_app.booking_venues SET played_by = 'Jon Hood, Long Tall Jefferson, Obliecht' WHERE id = 'f6fdb8fe-5091-4f5d-81b4-fb61101362af'; -- ISC
UPDATE protokoll_app.booking_venues SET played_by = 'Evelinn Trouble' WHERE id = 'ba09ea96-a45a-4cc0-9816-58fec09d7938'; -- Jumeaux Jazz Club
UPDATE protokoll_app.booking_venues SET played_by = 'Obliecht' WHERE id = 'fa7a9a7b-559b-4968-a952-c884b67cb004'; -- Kammgarn
UPDATE protokoll_app.booking_venues SET played_by = 'Jon Hood' WHERE id = 'b6de39a6-1f9e-4a4d-b666-f71f444e696d'; -- Kaserne
UPDATE protokoll_app.booking_venues SET played_by = 'Long Tall Jefferson' WHERE id = 'aac2949b-888f-4b04-8de6-3a4c2f317e47'; -- Kellertheater Brig
UPDATE protokoll_app.booking_venues SET played_by = 'Siselabonga' WHERE id = 'a0c50fd8-7735-4ff8-8294-11545e2c5ec9'; -- Kellertheater Vogelsang
UPDATE protokoll_app.booking_venues SET played_by = 'Ikan Hyu' WHERE id = 'b153d883-4f1d-473a-9272-a84150bf9ff5'; -- KFZ
UPDATE protokoll_app.booking_venues SET played_by = 'Ikan Hyu, Long Tall Jefferson' WHERE id = 'a1d6a989-5aab-42f6-bf16-dc7a93b61f7e'; -- Kiff (Foyer)
UPDATE protokoll_app.booking_venues SET played_by = 'Lolasister, Ikan Hyu' WHERE id = '0457a698-ca7e-4f63-826c-57f4d41ae068'; -- Kohi Kulturraum
UPDATE protokoll_app.booking_venues SET played_by = 'Ikan Hyu, Long Tall Jefferson' WHERE id = '1ecfa656-200f-40c3-8f88-523416cdfa18'; -- Schüür
UPDATE protokoll_app.booking_venues SET played_by = 'District Five, Mord Fuzztang, Siselabonga' WHERE id = '7093841b-3089-4097-a379-5630918e1cbf'; -- Kraftfeld
UPDATE protokoll_app.booking_venues SET played_by = 'Long Tall Jefferson' WHERE id = 'e12ba566-4eb2-4d3c-8302-7ff511048cd1'; -- Kreuzkultur
UPDATE protokoll_app.booking_venues SET played_by = 'Anna Aaron, Ikan Hyu' WHERE id = 'de9a6196-7913-4753-8e88-13801d610877'; -- Kulturladen Kula
UPDATE protokoll_app.booking_venues SET played_by = 'Long Tall Jefferson' WHERE id = '3942ccd6-e189-4818-a3ae-45e2b0e8f57f'; -- Kufa
UPDATE protokoll_app.booking_venues SET played_by = 'Long Tall Jefferson' WHERE id = '373e4ae7-ef6c-4864-9429-201a76bfc4d0'; -- Kulturwerk 118
UPDATE protokoll_app.booking_venues SET played_by = 'Ikan Hyu' WHERE id = '446be680-c76b-4c7e-84e6-2b800c3251d8'; -- Engelsburg
UPDATE protokoll_app.booking_venues SET played_by = 'Ikan Hyu' WHERE id = '11b2c0e0-0651-4c6f-825d-23a29d379447'; -- Faust
UPDATE protokoll_app.booking_venues SET played_by = 'Ikan Hyu' WHERE id = '8a0d9a3a-f781-42dc-81fd-aaedcb08baf7'; -- L'amalgame
UPDATE protokoll_app.booking_venues SET played_by = 'District Five' WHERE id = 'ad4cff51-f69a-4a27-9209-ef1b60cedda2'; -- La Graviere
UPDATE protokoll_app.booking_venues SET played_by = 'Long Tall Jefferson' WHERE id = '8bcebf24-edcf-4754-8d95-93b936262cca'; -- La Parenthèse
UPDATE protokoll_app.booking_venues SET played_by = 'District Five, One Sentence. Supervisor' WHERE id = '3e4d71e7-7888-404d-aed3-5fb959b22578'; -- Le Bout Du Monde
UPDATE protokoll_app.booking_venues SET played_by = 'District Five, Ikan Hyu' WHERE id = 'b528ef89-69a8-4da5-a1b0-9c4d03d19469'; -- Le Singe
UPDATE protokoll_app.booking_venues SET played_by = 'Siselabonga' WHERE id = 'baccd8bd-654f-4d5c-8bf9-57284cef7029'; -- Lido San Domenico
UPDATE protokoll_app.booking_venues SET played_by = 'Darjeeling, One Sentence. Supervisor' WHERE id = '01cdd197-997b-4a13-854b-7f440625df07'; -- Loch
UPDATE protokoll_app.booking_venues SET played_by = 'Ikan Hyu, Long Tall Jefferson' WHERE id = '1cfd8b7f-b1fd-4d0e-9ba3-467bef7a1592'; -- Mauz
UPDATE protokoll_app.booking_venues SET played_by = 'Ikan Hyu' WHERE id = 'ca6fe09e-37d7-49a9-8149-cfc0ddb515dd'; -- Mehrspur
UPDATE protokoll_app.booking_venues SET played_by = 'Jan Felix May, Ikan Hyu' WHERE id = 'e4ca3437-67d1-4f7f-9778-31927bdb3804'; -- Milla Club
UPDATE protokoll_app.booking_venues SET played_by = 'Siselabonga' WHERE id = '7d2c5ff8-c776-452a-8897-40ea908266b0'; -- Moods
UPDATE protokoll_app.booking_venues SET played_by = 'Faber, Ikan Hyu' WHERE id = '41a9bc15-808b-45dd-8f33-d9ac3db6b02e'; -- MUZ Club
UPDATE protokoll_app.booking_venues SET played_by = 'Fiona Fiasco' WHERE id = '3e4f7c78-02de-460b-91fa-91e0bdf2d7f8'; -- Mühle Hunziken
UPDATE protokoll_app.booking_venues SET played_by = 'District Five' WHERE id = '279bf83e-e9c3-4bd8-83d4-9427d09a39ac'; -- Noch besser Leben
UPDATE protokoll_app.booking_venues SET played_by = 'Mord Fuzztang' WHERE id = '4e37270d-f02d-4e11-9ae5-da7aec9e5bed'; -- Ned Music Club
UPDATE protokoll_app.booking_venues SET played_by = 'District Five, Evelinn Trouble, Ikan Hyu, Jon Hood, Long Tall Jefferson' WHERE id = 'e4a332b2-495e-42a7-a3d6-74d6dac73e40'; -- Neubad
UPDATE protokoll_app.booking_venues SET played_by = 'Jon Hood' WHERE id = '3379d20a-0152-4dde-8721-c7f453ab1a79'; -- Odeon
UPDATE protokoll_app.booking_venues SET played_by = 'District Five, Fiona Fiasco, One Sentence. Supervisor' WHERE id = '6207b8ee-822e-4ccf-8d8c-de10475ed4a9'; -- Palace
UPDATE protokoll_app.booking_venues SET played_by = 'Long Tall Jefferson' WHERE id = '8a695682-9932-4a5c-b981-0e2cbfef372e'; -- Pension Schmidt
UPDATE protokoll_app.booking_venues SET played_by = 'District Five, Omni Selassi' WHERE id = '4e00445e-951e-4b21-b2c0-e8da5ad923b9'; -- Point 11
UPDATE protokoll_app.booking_venues SET played_by = 'Long Tall Jefferson' WHERE id = '7c76f289-126c-4b80-ad74-e0c1128e4dcc'; -- Portier
UPDATE protokoll_app.booking_venues SET played_by = 'Long Tall Jefferson' WHERE id = '691661a4-5fcf-446d-b7ba-594ca2b3d580'; -- Presswerk
UPDATE protokoll_app.booking_venues SET played_by = 'District Five, One Sentence. Supervisor, Siselabonga' WHERE id = '61804d8d-224e-4f60-a21c-208a2cf1b431'; -- Progr (Turnhalle)
UPDATE protokoll_app.booking_venues SET played_by = 'District Five' WHERE id = '02b80ba3-c4d5-4003-9535-8e869ef96a24'; -- Renée
UPDATE protokoll_app.booking_venues SET played_by = 'Ikan Hyu, Siselabonga' WHERE id = '10e64dfa-9c0c-4692-860f-32524c1e54c3'; -- Rote Fabrik
UPDATE protokoll_app.booking_venues SET played_by = 'District Five, Fiona Fiasco, Ikan Hyu, One Sentence. Supervisor' WHERE id = '091f6709-d829-4c12-b512-65a681922455'; -- Royal
UPDATE protokoll_app.booking_venues SET played_by = 'Ikan Hyu' WHERE id = 'abfb3dec-0a5a-49c1-82c4-0e8d42a6739a'; -- Salzhaus
UPDATE protokoll_app.booking_venues SET played_by = 'Evelinn Trouble' WHERE id = '399c227c-9158-49ef-933f-7aa6cf4eba63'; -- Salzhaus
UPDATE protokoll_app.booking_venues SET played_by = 'Mord Fuzztang' WHERE id = '8c0d7cd3-262f-4d84-be32-1edce4872012'; -- Schokoladen
UPDATE protokoll_app.booking_venues SET played_by = 'Emilie Zoe, Ikan Hyu, Long Tall Jefferson, One Sentence. Supervisor' WHERE id = '827e7fb9-f86b-4bfc-a8fb-8ee81c40b559'; -- Schon Schön
UPDATE protokoll_app.booking_venues SET played_by = 'Mord Fuzztang, Omni Selassi' WHERE id = '0e32f8a7-45e4-4172-a12d-f061e7fc517a'; -- Schönegg Varieté
UPDATE protokoll_app.booking_venues SET played_by = 'Mord Fuzztang, Siselabonga' WHERE id = '78156475-6c09-4741-bc67-f45b2eebdb19'; -- Sender
UPDATE protokoll_app.booking_venues SET played_by = 'Mord Fuzztang' WHERE id = '43734eca-84f6-4c87-a23c-5bf26c00336a'; -- Slow Club
UPDATE protokoll_app.booking_venues SET played_by = 'Steiner & Madlaina, Ikan Hyu' WHERE id = '560f46f6-d1ec-4398-9649-236f92d6deb1'; -- Stereo Wonderland
UPDATE protokoll_app.booking_venues SET played_by = 'District Five, One Sentence. Supervisor' WHERE id = 'eaadbe19-1ad4-4237-99c8-7d85eb808f8e'; -- Südpol
UPDATE protokoll_app.booking_venues SET played_by = 'Omni Selassi' WHERE id = '134265de-f519-4bf9-b0ed-f5095f3e09e2'; -- The Green Door Store
UPDATE protokoll_app.booking_venues SET played_by = 'Long Tall Jefferson' WHERE id = 'a9a1026b-a9b1-4bd6-a3f6-e2dfbcf9d89b'; -- Trafo
UPDATE protokoll_app.booking_venues SET played_by = 'Long Tall Jefferson' WHERE id = '565bf418-7707-4ac9-a4dc-c383c7fba357'; -- Triebguet
UPDATE protokoll_app.booking_venues SET played_by = 'Domi Chansorn, Siselabonga' WHERE id = '2629644b-4a4d-4963-a662-e8a535bfe5b3'; -- Usine à Gaz
UPDATE protokoll_app.booking_venues SET played_by = 'District Five' WHERE id = 'a8f967e2-8dbf-4a34-9bf2-6f1006e49e70'; -- Weltecho
UPDATE protokoll_app.booking_venues SET played_by = 'Ikan Hyu' WHERE id = '85053db7-93b6-4c81-95f7-d9dc38d7400e'; -- Werk 2
UPDATE protokoll_app.booking_venues SET played_by = 'Omni Selassi' WHERE id = '0bd328dc-3e26-4d86-a30d-d36e32196254'; -- Wharf Chambers
UPDATE protokoll_app.booking_venues SET played_by = 'Ikan Hyu' WHERE id = '5e174fdd-a4f6-4d4c-aa0a-14ad0e99af6a'; -- Z-Bau

-- New venues and festivals.
INSERT INTO protokoll_app.booking_venues (workspace_id, name, city, country, canton, kind, played_by) VALUES
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Beserlpark Festival', 'Mank', 'AT', 'Niederösterreich', 'festival', 'Ikan Hyu'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Bogenfest', 'Innsbruck', 'AT', 'Tirol', 'festival', 'Ikan Hyu'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Free Tree Open Air', 'Ried im Innkreis', 'AT', 'Oberösterreich', 'festival', 'Ikan Hyu'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Poolbar Festival', 'Feldkirch', 'AT', 'Vorarlberg', 'festival', 'Fiona Fiasco'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Wiener Festwochen', 'Wien', 'AT', 'Wien', 'festival', 'District Five'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Wurst vom Hund Ball', 'Linz', 'AT', 'Oberösterreich', 'festival', 'Ikan Hyu'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Arcas Rock', 'Chur', 'CH', 'GR', 'festival', 'Fiona Fiasco'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Earthquake Openair', 'Herzogenbuchsee', 'CH', 'BE', 'festival', 'Ikan Hyu'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Echolot Festival', 'Luzern', 'CH', 'LU', 'festival', 'District Five'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Facciamo la Corte!', 'Lugano', 'CH', 'TI', 'festival', 'Mord Fuzztang'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Festimixx Renens', 'Renens', 'CH', 'VD', 'festival', 'One Sentence. Supervisor'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Festival am Gleis', 'Aarau', 'CH', 'AG', 'festival', 'Obliecht'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Festival des Arcs', 'Ehrendingen', 'CH', 'AG', 'festival', 'Mord Fuzztang'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Festival du Gibloux', 'Fribourg', 'CH', 'FR', 'festival', 'Fiona Fiasco'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'FIDS Openair', 'Churwalden', 'CH', 'GR', 'festival', 'Ikan Hyu'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Fête de la Musique Crans-Montana', 'Crans-Montana', 'CH', 'VS', 'festival', 'Siselabonga'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Gartenfestival', 'Bern', 'CH', 'BE', 'festival', 'Fiona Fiasco'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'GuHä? Openair', 'Sumiswald', 'CH', 'BE', 'festival', 'Mord Fuzztang'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Halt auf Verlangen', 'Engelberg', 'CH', 'OW', 'festival', 'Mord Fuzztang'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Horizont PFF FFS', 'Winterthur', 'CH', 'ZH', 'festival', 'Ikan Hyu'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'JVAL Openair', 'Begnins', 'CH', 'VD', 'festival', 'Ikan Hyu'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Konkret Festival', 'Greifensee', 'CH', 'ZH', 'festival', 'Mord Fuzztang'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Kultur verussen', 'Lichtensteig', 'CH', 'SG', 'festival', 'Obliecht'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Kulturfestival St. Gallen', 'St. Gallen', 'CH', 'SG', 'festival', 'Obliecht'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Lauschallee', 'Brugg', 'CH', 'AG', 'festival', 'Ikan Hyu'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Looren Openair', 'Hinwil', 'CH', 'ZH', 'festival', 'Ikan Hyu'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Luzern Live', 'Luzern', 'CH', 'LU', 'festival', 'Ikan Hyu, Long Tall Jefferson, Obliecht, Siselabonga'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'm4music', 'Zürich', 'CH', 'ZH', 'festival', 'Obliecht'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Maquis Dékalé', 'Genf', 'CH', 'GE', 'festival', 'Siselabonga'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Moon & Stars', 'Locarno', 'CH', 'TI', 'festival', 'Ikan Hyu, Long Tall Jefferson'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Musig i de Altstadt', 'Aarau', 'CH', 'AG', 'festival', 'Siselabonga'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'NON Openair', 'Meggen/Luzern', 'CH', 'LU', 'festival', 'District Five'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Nova Jazz', 'Yverdon-les-Bains', 'CH', 'VD', 'festival', 'District Five'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Nox Orae', 'Vevey', 'CH', 'VD', 'festival', 'Mord Fuzztang'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Offbeat Jazzfestival Basel', 'Basel', 'CH', 'BS', 'festival', 'Siselabonga'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Open Air Lumnezia', 'Degen', 'CH', 'GR', 'festival', 'Ikan Hyu'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'OpenAir St. Gallen', 'St. Gallen', 'CH', 'SG', 'festival', 'Obliecht'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Parkonia', 'Bern', 'CH', 'BE', 'festival', 'Siselabonga'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Project Agora Festival', 'Basel', 'CH', 'BS', 'festival', 'District Five'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Rock am Weier', 'Wil', 'CH', 'SG', 'festival', 'Ikan Hyu'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Rock the Frog', 'Hugelshofen', 'CH', 'TG', 'festival', 'Mord Fuzztang'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Rock''R Sauvage', 'Porrentruy', 'CH', 'JU', 'festival', 'Ikan Hyu'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Sallee (Salzhaus Brugg)', 'Brugg', 'CH', 'AG', 'festival', 'One Sentence. Supervisor'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Schmittner Openair', 'Schmitten', 'CH', 'FR', 'festival', 'Ikan Hyu'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Spagat Klubfestival', 'St. Gallen', 'CH', 'SG', 'festival', 'Obliecht'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Stanser Musiktage', 'Stans', 'CH', 'NW', 'festival', 'Björn Magnusson, Domi Chansorn, Evelinn Trouble, Siselabonga'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Stars in Town', 'Schaffhausen', 'CH', 'SH', 'festival', 'Ikan Hyu'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Stimmen Festival Ettiswil', 'Ettiswil', 'CH', 'LU', 'festival', 'Long Tall Jefferson'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Sub Divo', 'Brugg', 'CH', 'AG', 'festival', 'Mord Fuzztang'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Säbeli Bum – Happyland', 'Bern', 'CH', 'BE', 'festival', 'Ikan Hyu'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Women''s EURO 2025 Fanzone', 'Basel', 'CH', 'BS', 'festival', 'Ikan Hyu'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'éther festival', 'Locarno', 'CH', 'TI', 'festival', 'District Five'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Bucht der Träumer', 'Frankfurt (Oder)', 'DE', 'Brandenburg', 'festival', 'Ikan Hyu'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Haldern Pop Festival', 'Rees', 'DE', 'Nordrhein-Westfalen', 'festival', 'District Five, One Sentence. Supervisor'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Heimspiel Knyphausen Festival', 'Eltville', 'DE', 'Hessen', 'festival', 'One Sentence. Supervisor'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Luegstock Festival', 'Oberaudorf', 'DE', 'Bayern', 'festival', 'Ikan Hyu'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Rock am Bach', 'Kirchzarten', 'DE', 'Baden-Württemberg', 'festival', 'Siselabonga'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Rocken am Brocken', 'Elend', 'DE', 'Sachsen-Anhalt', 'festival', 'Ikan Hyu'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Superfest Dresden', 'Dresden', 'DE', 'Sachsen', 'festival', 'Mord Fuzztang'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Zant', 'Ulm', 'DE', 'Baden-Württemberg', 'festival', 'Ikan Hyu'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Zugvögel Festival', 'Mechernich', 'DE', 'Nordrhein-Westfalen', 'festival', 'Ikan Hyu'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Block Party Festival (Supersonic)', 'Paris', 'FR', 'Île-de-France', 'festival', 'One Sentence. Supervisor'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'MaMA Festival', 'Paris', 'FR', 'Île-de-France', 'festival', 'Ikan Hyu'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Fekete Zaj Festival', 'Sástó', 'HU', 'Heves', 'festival', 'Omni Selassi'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Novara Jazz Festival', 'Novara', 'IT', 'Piemont', 'festival', 'District Five'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Braillė Satellitė', 'Vilnius', 'LT', 'Vilnius', 'festival', 'Omni Selassi'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Koll an Aktioun', 'Luxemburg', 'LU', 'Luxemburg', 'festival', 'Ikan Hyu'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Vikendica Festival', 'Amsterdam, Rotterdam, Groningen, Eindhoven', 'NL', NULL, 'festival', 'Omni Selassi'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'B72', 'Wien', 'AT', 'Wien', 'venue', 'Ikan Hyu'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'OKH Offenes Kulturhaus', 'Vöcklabruck', 'AT', 'Oberösterreich', 'venue', 'Ikan Hyu'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Raumschiff', 'Linz', 'AT', 'Oberösterreich', 'venue', 'District Five'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'APA KultA', 'Olten', 'CH', 'SO', 'venue', 'Fiona Fiasco, Jon Hood'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Atelier Hinterrüti', 'Horgen', 'CH', 'ZH', 'venue', 'Long Tall Jefferson'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Bar am Egge', 'Zürich', 'CH', 'ZH', 'venue', 'Fiona Fiasco, Long Tall Jefferson'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Barfussbar Frauenbadi', 'Zürich', 'CH', 'ZH', 'venue', 'Long Tall Jefferson'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Bongo Joe Records', 'Genf', 'CH', 'GE', 'venue', 'District Five'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Boschbar', 'Zürich', 'CH', 'ZH', 'venue', 'Mord Fuzztang'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Burgbachkeller', 'Zug', 'CH', 'ZG', 'venue', 'Long Tall Jefferson'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Bündner Rigi', 'Ilanz', 'CH', 'GR', 'venue', 'Omni Selassi'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Cafete Reitschule', 'Bern', 'CH', 'BE', 'venue', 'Mord Fuzztang'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Central Uster', 'Uster', 'CH', 'ZH', 'venue', 'Long Tall Jefferson'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Centre de Culture ABC', 'La Chaux-de-Fonds', 'CH', 'NE', 'venue', 'Omni Selassi'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Ehem. Krematorium Friedhof Sihlfeld', 'Zürich', 'CH', 'ZH', 'venue', 'Fiona Fiasco'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Eldorado', 'Biel', 'CH', 'BE', 'venue', 'Mord Fuzztang'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Folk Café', 'St. Gallen', 'CH', 'SG', 'venue', 'Long Tall Jefferson'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Fondation Beyeler', 'Riehen', 'CH', 'BS', 'venue', 'Siselabonga'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Grande Salle de l''Abbaye', 'Le Pont', 'CH', 'VD', 'venue', 'Omni Selassi'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Gwölb Rikon', 'Winterthur', 'CH', 'ZH', 'venue', 'Siselabonga'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Heimwehfluh', 'Interlaken', 'CH', 'BE', 'venue', 'Long Tall Jefferson'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Johanneskirche', 'Zürich', 'CH', 'ZH', 'venue', 'Domi Chansorn'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Kasheme', 'Zürich', 'CH', 'ZH', 'venue', 'Siselabonga'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Kaufleuten', 'Zürich', 'CH', 'ZH', 'venue', 'Evelinn Trouble, Fiona Fiasco, Long Tall Jefferson'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Kirche Oberstrass', 'Zürich', 'CH', 'ZH', 'venue', 'Long Tall Jefferson'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Klangbad, ABZ Siedlungslokal Waidfussweg', 'Zürich', 'CH', 'ZH', 'venue', 'Domi Chansorn'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Kleintheater', 'Luzern', 'CH', 'LU', 'venue', 'Obliecht'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Kleintheater Somehuus', 'Sursee', 'CH', 'LU', 'venue', 'Long Tall Jefferson'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Kulturbahnhof Affoltern', 'Zürich', 'CH', 'ZH', 'venue', 'Siselabonga'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Kulturhalle Sägegasse', 'Burgdorf', 'CH', 'BE', 'venue', 'One Sentence. Supervisor'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Kulturhaus Apollo', 'Kreuzlingen', 'CH', 'TG', 'venue', 'One Sentence. Supervisor'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Kulturmarkt', 'Zürich', 'CH', 'ZH', 'venue', 'Evelinn Trouble'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Kunsteisbahn Kawede', 'Bern', 'CH', 'BE', 'venue', 'Mord Fuzztang'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Käpt''n Holger', 'Langnau i. E.', 'CH', 'BE', 'venue', 'Ikan Hyu'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'L''Écurie', 'Genf', 'CH', 'GE', 'venue', 'Omni Selassi'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'La Brèche', 'Lausanne', 'CH', 'VD', 'venue', 'Omni Selassi'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'La Ruche', 'Hochdorf', 'CH', 'LU', 'venue', 'Long Tall Jefferson'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'La Voirie', 'Biel', 'CH', 'BE', 'venue', 'Fiona Fiasco'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Le Catalpa', 'Genf', 'CH', 'GE', 'venue', 'Long Tall Jefferson'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Mikro', 'Zürich', 'CH', 'ZH', 'venue', 'District Five'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Orbital Garden', 'Bern', 'CH', 'BE', 'venue', 'Domi Chansorn'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Oriental-Vevey', 'Vevey', 'CH', 'VD', 'venue', 'Evelinn Trouble'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Polenta7000', 'Chur', 'CH', 'GR', 'venue', 'Ikan Hyu'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Pöstlikeller', 'Pontresina', 'CH', 'GR', 'venue', 'Long Tall Jefferson'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Radio Vostok', 'Genf', 'CH', 'GE', 'venue', 'Mord Fuzztang'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Rakete Bar @ GZ Bachwiesen', 'Zürich', 'CH', 'ZH', 'venue', 'Long Tall Jefferson'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Seeplatz', 'Wädenswil', 'CH', 'ZH', 'venue', 'Ikan Hyu'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Serge & Peppers Records', 'Bern', 'CH', 'BE', 'venue', 'Long Tall Jefferson'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Skihütte Feldis', 'Feldis/Thusis', 'CH', 'GR', 'venue', 'Mord Fuzztang, Obliecht, One Sentence. Supervisor'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Société de consommation', 'La Chaux-de-Fonds', 'CH', 'NE', 'venue', 'District Five'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Soul Bar', 'Lotzwil', 'CH', 'BE', 'venue', 'Long Tall Jefferson'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Stade de Gurzelen', 'Biel', 'CH', 'BE', 'venue', 'Omni Selassi'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Sternenkeller', 'Rüti', 'CH', 'ZH', 'venue', 'Ikan Hyu'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Sudhaus (Kaserne)', 'Basel', 'CH', 'BS', 'venue', 'One Sentence. Supervisor'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'TaB* Theater am Bahnhof', 'Reinach', 'CH', 'AG', 'venue', 'Obliecht'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'The Millers', 'Zürich', 'CH', 'ZH', 'venue', 'Evelinn Trouble'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Théâtre de Grand-Champ', 'Gland', 'CH', 'VD', 'venue', 'Siselabonga'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Tunnel Glarus', 'Glarus', 'CH', 'GL', 'venue', 'District Five, Mord Fuzztang'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Universität Zürich Zentrum', 'Zürich', 'CH', 'ZH', 'venue', 'Siselabonga'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Waxy Bar', 'Zürich', 'CH', 'ZH', 'venue', 'Björn Magnusson, Domi Chansorn, Evelinn Trouble, Long Tall Jefferson, Mord Fuzztang'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'wydeKANTINE', 'Dornach', 'CH', 'SO', 'venue', 'Long Tall Jefferson'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Ziegelhütte', 'Zürich', 'CH', 'ZH', 'venue', 'Long Tall Jefferson'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Zitrone Manegg', 'Zürich', 'CH', 'ZH', 'venue', 'Mord Fuzztang'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Café V Lese', 'Prag', 'CZ', 'Prag', 'venue', 'Ikan Hyu'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Bahnhof Kötzting', 'Bad Kötzting', 'DE', 'Bayern', 'venue', 'Long Tall Jefferson'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Bedroomdisco', 'Darmstadt', 'DE', 'Hessen', 'venue', 'Long Tall Jefferson'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Blechsonne', 'Galenbeck', 'DE', 'Mecklenburg-Vorpommern', 'venue', 'Omni Selassi'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Café Museum', 'Passau', 'DE', 'Bayern', 'venue', 'Long Tall Jefferson'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Emma 23', 'Heilbronn', 'DE', 'Baden-Württemberg', 'venue', 'District Five'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Freiraum', 'Übersee', 'DE', 'Bayern', 'venue', 'Long Tall Jefferson'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Garagen', 'Köln', 'DE', 'Nordrhein-Westfalen', 'venue', 'Ikan Hyu'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Haus in Spay', 'Zell', 'DE', 'Rheinland-Pfalz', 'venue', 'One Sentence. Supervisor'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Hitness Club', 'Leipzig', 'DE', 'Sachsen', 'venue', 'Fiona Fiasco'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'HOTO Gallery', 'Berlin', 'DE', 'Berlin', 'venue', 'Long Tall Jefferson'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Häkken', 'Hamburg', 'DE', 'Hamburg', 'venue', 'Ikan Hyu'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Kinett', 'Kusel', 'DE', 'Rheinland-Pfalz', 'venue', 'One Sentence. Supervisor'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Kino 35', 'Fulda', 'DE', 'Hessen', 'venue', 'Long Tall Jefferson'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Kofferfabrik', 'Fürth', 'DE', 'Bayern', 'venue', 'Ikan Hyu'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Kulturbahnhof KuBa', 'Donaueschingen', 'DE', 'Baden-Württemberg', 'venue', 'Long Tall Jefferson'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Le Pirate', 'Rosenheim', 'DE', 'Bayern', 'venue', 'Long Tall Jefferson'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'leipzig-ost', 'Leipzig', 'DE', 'Sachsen', 'venue', 'Omni Selassi'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Lido', 'Berlin', 'DE', 'Berlin', 'venue', 'Fiona Fiasco'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Lollipop', 'Kempten', 'DE', 'Bayern', 'venue', 'Mord Fuzztang'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Mikropol', 'Berlin', 'DE', 'Berlin', 'venue', 'Ikan Hyu'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Musikkombinat', 'Magdeburg', 'DE', 'Sachsen-Anhalt', 'venue', 'Ikan Hyu'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Neue Welt', 'Ingolstadt', 'DE', 'Bayern', 'venue', 'Long Tall Jefferson'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Neuneinhalb', 'Bayreuth', 'DE', 'Bayern', 'venue', 'Ikan Hyu'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Oberstübchen', 'Regen', 'DE', 'Bayern', 'venue', 'Omni Selassi'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Rechenzentrum', 'Potsdam', 'DE', 'Brandenburg', 'venue', 'Long Tall Jefferson'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Schmitzundkunzt', 'Köln', 'DE', 'Nordrhein-Westfalen', 'venue', 'Omni Selassi'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'StadtPalais', 'Stuttgart', 'DE', 'Baden-Württemberg', 'venue', 'Ikan Hyu'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'TAM TAM Treppenbar', 'München', 'DE', 'Bayern', 'venue', 'Omni Selassi'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Trixxxter', 'Berlin', 'DE', 'Berlin', 'venue', 'Omni Selassi'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Tschoch', 'Leipzig', 'DE', 'Sachsen', 'venue', 'Long Tall Jefferson'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'W1', 'Regensburg', 'DE', 'Bayern', 'venue', 'Long Tall Jefferson'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Werkstatthaus', 'Stuttgart', 'DE', 'Baden-Württemberg', 'venue', 'Ikan Hyu, Long Tall Jefferson'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Wohnzimmerkonzert', 'Bonn', 'DE', 'Nordrhein-Westfalen', 'venue', 'Long Tall Jefferson'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Cabaret Voltá', 'Tallinn', 'EE', 'Harjumaa', 'venue', 'Omni Selassi'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Pethaus', 'Tampere', 'FI', 'Pirkanmaa', 'venue', 'Omni Selassi'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Bar Italia Records', 'Paris', 'FR', 'Île-de-France', 'venue', 'Fiona Fiasco'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Bar à Bulles', 'Paris', 'FR', 'Île-de-France', 'venue', 'Ikan Hyu'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Diamant d''Or', 'Strassburg', 'FR', 'Grand Est', 'venue', 'Omni Selassi'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Grrrnd Zero', 'Lyon', 'FR', 'Auvergne-Rhône-Alpes', 'venue', 'Omni Selassi'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Joker''s Pub', 'Angers', 'FR', 'Pays de la Loire', 'venue', 'One Sentence. Supervisor'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'L''Astroclub', 'Orléans', 'FR', 'Centre-Val de Loire', 'venue', 'One Sentence. Supervisor'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'L''ubik', 'Nantes', 'FR', 'Pays de la Loire', 'venue', 'One Sentence. Supervisor'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'La Boule Noire', 'Paris', 'FR', 'Île-de-France', 'venue', 'Fiona Fiasco'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'La Fosse', 'Laval', 'FR', 'Pays de la Loire', 'venue', 'One Sentence. Supervisor'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'La Pointe Lafayette', 'Paris', 'FR', 'Île-de-France', 'venue', 'Fiona Fiasco'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Le Grand Mix', 'Tourcoing', 'FR', 'Hauts-de-France', 'venue', 'Fiona Fiasco'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Les Étoiles', 'Paris', 'FR', 'Île-de-France', 'venue', 'Fiona Fiasco'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Supersonic', 'Paris', 'FR', 'Île-de-France', 'venue', 'District Five, One Sentence. Supervisor'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Zéro Degré Est', 'Les Roches-l''Évêque', 'FR', 'Centre-Val de Loire', 'venue', 'One Sentence. Supervisor'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Hatch', 'Sheffield', 'GB', 'England', 'venue', 'Omni Selassi'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Strange Brew', 'Bristol', 'GB', 'England', 'venue', 'Omni Selassi'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'The Abbey', 'Manchester', 'GB', 'England', 'venue', 'Fiona Fiasco'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'The Jam Jar', 'Bristol', 'GB', 'England', 'venue', 'Siselabonga'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'The Lower Third', 'London', 'GB', 'England', 'venue', 'Fiona Fiasco'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'The Lubber Fiend', 'Newcastle', 'GB', 'England', 'venue', 'Omni Selassi'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'The New Adelphi Club', 'Hull', 'GB', 'England', 'venue', 'Omni Selassi'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'The Old Dispensary', 'London (Camberwell)', 'GB', 'England', 'venue', 'Omni Selassi'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Pontoon', 'Budapest', 'HU', 'Budapest', 'venue', 'Omni Selassi'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'BAM', 'Ragusa', 'IT', 'Sizilien', 'venue', 'Ikan Hyu'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'BASIS Vinschgau', 'Schlanders', 'IT', 'Trentino-Südtirol', 'venue', 'Ikan Hyu'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Castello d''Aquino', 'Avellino', 'IT', 'Kampanien', 'venue', 'Siselabonga'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'DeLiri Cafè & Bistrot', 'Sora', 'IT', 'Latium', 'venue', 'Siselabonga'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Imbarchino', 'Turin', 'IT', 'Piemont', 'venue', 'Omni Selassi'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'MA', 'Catania', 'IT', 'Sizilien', 'venue', 'Ikan Hyu'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Mind', 'Palermo', 'IT', 'Sizilien', 'venue', 'Ikan Hyu'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Mishima', 'Terni', 'IT', 'Umbrien', 'venue', 'Siselabonga'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'PocoLoco House of Music', 'Paganica', 'IT', 'Abruzzen', 'venue', 'Siselabonga'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Sonica', 'Syrakus', 'IT', 'Sizilien', 'venue', 'Ikan Hyu'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Spettro', 'Brescia', 'IT', 'Lombardei', 'venue', 'Omni Selassi'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Club Upset', 'Nagoya', 'JP', 'Aichi', 'venue', 'District Five'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Flowers Loft', 'Tokio (Setagaya)', 'JP', 'Tokio', 'venue', 'District Five'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Koenji Club Roots', 'Tokio', 'JP', 'Tokio', 'venue', 'District Five'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Namba Mele', 'Osaka', 'JP', 'Osaka', 'venue', 'District Five'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Pepperland', 'Okayama', 'JP', 'Okayama', 'venue', 'District Five'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'TAK Theater', 'Schaan', 'LI', 'Oberland', 'venue', 'Evelinn Trouble'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'SODAS 2123', 'Vilnius', 'LT', 'Vilnius', 'venue', 'Omni Selassi'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Tavare 1983', 'Riga', 'LV', 'Riga', 'venue', 'Omni Selassi'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Theater de Nieuwe Vorst', 'Tilburg', 'NL', 'Nordbrabant', 'venue', 'Omni Selassi'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Vonk', 'Hilversum', 'NL', 'Nordholland', 'venue', 'Omni Selassi'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Blitz', 'Oslo', 'NO', 'Oslo', 'venue', 'Omni Selassi'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Kołorking Muzyczny', 'Poznań', 'PL', 'Großpolen', 'venue', 'District Five'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Fyrens Ölkafé', 'Göteborg', 'SE', 'Västra Götaland', 'venue', 'Omni Selassi'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Center Mladih', 'Koper', 'SI', 'Obalno-kraška', 'venue', 'Ikan Hyu'),
    ('5b8091d1-525c-4ed6-8549-16206d539c9c', 'Pink Whale', 'Bratislava', 'SK', 'Bratislava', 'venue', 'Omni Selassi');

COMMIT;

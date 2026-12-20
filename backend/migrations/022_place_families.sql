-- 022: the five place families (Nature, Protected areas, Culture & heritage, Entertainment, Urban) add camping sites,
--   theme parks and cruise destinations as place types. Tag the places that are known to have them (adds, never removes).
UPDATE destinations d SET tags = ARRAY(SELECT DISTINCT unnest(d.tags || v.add)) FROM (VALUES
  ('Maasai Mara', ARRAY['campsite']::text[]),
  ('Bariloche', ARRAY['campsite']::text[]),
  ('Sedona', ARRAY['campsite']::text[]),
  ('Reykjavík and the South Coast', ARRAY['campsite']::text[]),
  ('Dubai', ARRAY['themepark', 'resort', 'cruise']::text[]),
  ('Bangkok', ARRAY['themepark']::text[]),
  ('Zanzibar', ARRAY['resort']::text[]),
  ('Bali', ARRAY['resort']::text[]),
  ('Phu Quoc', ARRAY['resort']::text[]),
  ('Sardinia', ARRAY['resort']::text[]),
  ('Diani Beach', ARRAY['resort']::text[]),
  ('Okinawa', ARRAY['resort']::text[]),
  ('Santorini', ARRAY['resort', 'cruise']::text[]),
  ('Istanbul', ARRAY['cruise']::text[]),
  ('Rio de Janeiro', ARRAY['cruise']::text[]),
  ('Cape Town', ARRAY['cruise']::text[])
) AS v(name, add)
WHERE lower(d.name) = lower(v.name) AND cardinality(d.tags) > 0;

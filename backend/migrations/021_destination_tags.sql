-- 021: Explore filters. Each destination gets tags from the catalogue in app/tag_catalogue.py
--   (kind of place, things to do, budget, who it suits, atmosphere, access, safety, trip length, climate, heritage).
ALTER TABLE destinations ADD COLUMN IF NOT EXISTS tags text[] NOT NULL DEFAULT '{}';
CREATE INDEX IF NOT EXISTS destinations_tags_idx ON destinations USING gin (tags);

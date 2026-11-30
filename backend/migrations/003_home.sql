-- Romoa: Home screen.
-- What each destination is good for (matched to travellers' interests), so Home can sort and filter it.

ALTER TABLE destinations
  ADD COLUMN interests text[] NOT NULL DEFAULT '{}' CHECK (romoa_valid_interests(interests));

UPDATE destinations SET interests = CASE slug
  WHEN 'mombasa'  THEN ARRAY['beach', 'culture', 'spa']
  WHEN 'zanzibar' THEN ARRAY['beach', 'culture', 'nature', 'adventure']
  WHEN 'kyoto'    THEN ARRAY['culture', 'nature', 'spa']
  WHEN 'lisbon'   THEN ARRAY['culture', 'night']
  ELSE interests
END;

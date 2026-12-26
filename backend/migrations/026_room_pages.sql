-- Each room gets its own page in Romoa Host: its own photos, what is in the room, and the needs it meets.
ALTER TABLE rooms ADD COLUMN IF NOT EXISTS photos text[] NOT NULL DEFAULT '{}';
ALTER TABLE rooms ADD COLUMN IF NOT EXISTS amenities text[] NOT NULL DEFAULT '{}';
ALTER TABLE rooms ADD COLUMN IF NOT EXISTS needs text[] NOT NULL DEFAULT '{}';

-- Rooms that exist today start with the needs their stay already says it meets.
UPDATE rooms r SET needs = b.needs_supported FROM businesses b WHERE b.id = r.business_id AND r.needs = '{}';

ALTER TABLE rooms ADD CONSTRAINT rooms_needs_valid CHECK (romoa_valid_needs(needs));
ALTER TABLE rooms ADD CONSTRAINT rooms_photos_max CHECK (cardinality(photos) <= 12);

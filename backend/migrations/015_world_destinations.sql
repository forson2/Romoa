-- 015: photo spots can carry who took the photo (open-licence photos must show it),
-- and destination photos can keep a longer credit such as "Jane Doe · CC BY-SA 4.0".
ALTER TABLE places ADD COLUMN IF NOT EXISTS photo_credit text NOT NULL DEFAULT '' CHECK (length(photo_credit) <= 80);
ALTER TABLE destination_photos DROP CONSTRAINT IF EXISTS destination_photos_credit_check;
ALTER TABLE destination_photos ADD CONSTRAINT destination_photos_credit_check CHECK (length(credit) <= 80);

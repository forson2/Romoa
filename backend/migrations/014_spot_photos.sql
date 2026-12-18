-- Photo spots get a picture, so travellers see an example shot before they go.
-- Admin adds photo spots (and things to do) per destination in Admin › Places.
ALTER TABLE places ADD COLUMN IF NOT EXISTS photo_url text NOT NULL DEFAULT ''
  CHECK (photo_url = '' OR photo_url ~ '^/media/[A-Za-z0-9_-]{16,64}\.(jpg|png|webp)$');

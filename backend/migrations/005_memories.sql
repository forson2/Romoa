-- Romoa: ticking off plans, rating destinations, and memories with photos.

-- ---------- ticking off your plan ----------
ALTER TABLE plan_items
  ADD COLUMN done_at     timestamptz,
  ADD COLUMN memory_note text NOT NULL DEFAULT '' CHECK (length(memory_note) <= 500);

-- ---------- destination ratings ----------
-- One rating per traveller per destination. Rows with no user are the starting ratings loaded with the sample data.
CREATE TABLE destination_ratings (
  id             bigserial PRIMARY KEY,
  destination_id int  NOT NULL REFERENCES destinations(id) ON DELETE CASCADE,
  user_id        uuid REFERENCES users(id) ON DELETE CASCADE,
  rating         smallint NOT NULL CHECK (rating BETWEEN 1 AND 5),
  created_at     timestamptz NOT NULL DEFAULT now(),
  updated_at     timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX destination_ratings_one_each ON destination_ratings (destination_id, user_id) WHERE user_id IS NOT NULL;
CREATE INDEX destination_ratings_dest ON destination_ratings (destination_id);

-- ---------- memories ----------
CREATE TABLE memories (
  id         bigserial PRIMARY KEY,
  trip_id    uuid NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  day        smallint NOT NULL CHECK (day BETWEEN 0 AND 30),
  mood       text NOT NULL DEFAULT '' CHECK (mood IN ('', 'amazing', 'happy', 'calm', 'tired', 'mixed')),
  story      text NOT NULL DEFAULT '' CHECK (length(story) <= 2000),
  visibility text NOT NULL DEFAULT 'me' CHECK (visibility IN ('me', 'trip', 'tip')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (trip_id, day)
);

-- Photos you uploaded. A photo belongs to one of your memories, optionally to one moment (plan item) of that day.
CREATE TABLE memory_photos (
  id           bigserial PRIMARY KEY,
  user_id      uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  memory_id    bigint REFERENCES memories(id) ON DELETE CASCADE,
  plan_item_id bigint REFERENCES plan_items(id) ON DELETE SET NULL,
  path         text NOT NULL UNIQUE,          -- file name in the media folder
  is_cover     boolean NOT NULL DEFAULT false,
  position     int NOT NULL DEFAULT 0,
  created_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX memory_photos_memory ON memory_photos (memory_id, position, id);
CREATE INDEX memory_photos_user ON memory_photos (user_id, created_at);

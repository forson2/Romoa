-- Romoa: Explore, Map, Book and Profile.
--   * services (massage, photographers, guides, drivers, chefs) with a short line and length
--   * reviews of stays and services
--   * places on the map: photo spots, quiet spaces and things to do
--   * likes, comments and "helpful" marks on destinations; saved stays and destinations
--   * trips with a day-by-day plan

-- ---------- destinations: a little more to show ----------
ALTER TABLE destinations
  ADD COLUMN tagline     text NOT NULL DEFAULT '' CHECK (length(tagline) <= 80),
  ADD COLUMN best_months text NOT NULL DEFAULT '' CHECK (length(best_months) <= 40);

UPDATE destinations SET
  tagline = CASE slug
    WHEN 'mombasa'  THEN 'Beaches & Old Town'
    WHEN 'zanzibar' THEN 'Islands & Stone Town'
    WHEN 'kyoto'    THEN 'Temples & gardens'
    WHEN 'lisbon'   THEN 'Hills & old trams'
    ELSE tagline END,
  best_months = CASE slug
    WHEN 'mombasa'  THEN 'Jan–Mar'
    WHEN 'zanzibar' THEN 'Jun–Oct'
    WHEN 'kyoto'    THEN 'Mar–May'
    WHEN 'lisbon'   THEN 'Apr–Jun'
    ELSE best_months END;

-- ---------- services ----------
ALTER TABLE businesses
  ADD COLUMN tagline        text NOT NULL DEFAULT '' CHECK (length(tagline) <= 120),
  ADD COLUMN duration_label text NOT NULL DEFAULT '' CHECK (length(duration_label) <= 40);

CREATE FUNCTION romoa_is_stay(k business_kind) RETURNS boolean LANGUAGE sql IMMUTABLE AS $$
  SELECT k IN ('hotel', 'guesthouse', 'lodge', 'apartment')
$$;

-- ---------- reviews ----------
CREATE TABLE reviews (
  id             bigserial PRIMARY KEY,
  business_id    uuid NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  author_id      uuid REFERENCES users(id) ON DELETE SET NULL,
  author_name    text NOT NULL CHECK (length(btrim(author_name)) BETWEEN 1 AND 60),
  traveller_type text NOT NULL DEFAULT '' CHECK (traveller_type IN ('', 'family', 'halal', 'solo', 'couple', 'friends', 'access')),
  rating         smallint NOT NULL CHECK (rating BETWEEN 1 AND 5),
  body           text NOT NULL CHECK (length(btrim(body)) BETWEEN 1 AND 2000),
  created_at     timestamptz NOT NULL DEFAULT now(),
  UNIQUE (business_id, author_id)
);
CREATE INDEX reviews_business ON reviews (business_id, created_at DESC);

-- ---------- places on the map ----------
CREATE TABLE places (
  id             serial PRIMARY KEY,
  destination_id int NOT NULL REFERENCES destinations(id) ON DELETE CASCADE,
  kind           text NOT NULL CHECK (kind IN ('photo', 'quiet', 'todo')),
  tag            text NOT NULL DEFAULT '' CHECK (length(tag) <= 30),      -- e.g. Beaches, Culture
  name           text NOT NULL CHECK (length(btrim(name)) BETWEEN 2 AND 120),
  note           text NOT NULL DEFAULT '' CHECK (length(note) <= 200),
  best_time      text NOT NULL DEFAULT '' CHECK (length(best_time) <= 40),
  lat            double precision NOT NULL CHECK (lat BETWEEN -90 AND 90),
  lng            double precision NOT NULL CHECK (lng BETWEEN -180 AND 180),
  UNIQUE (destination_id, name)
);
CREATE INDEX places_dest ON places (destination_id, kind);

-- ---------- likes, comments, saves ----------
CREATE TABLE destination_likes (
  destination_id int  NOT NULL REFERENCES destinations(id) ON DELETE CASCADE,
  user_id        uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at     timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (destination_id, user_id)
);

CREATE TABLE destination_comments (
  id             bigserial PRIMARY KEY,
  destination_id int NOT NULL REFERENCES destinations(id) ON DELETE CASCADE,
  user_id        uuid REFERENCES users(id) ON DELETE SET NULL,
  author_name    text NOT NULL CHECK (length(btrim(author_name)) BETWEEN 1 AND 60),
  traveller_type text NOT NULL DEFAULT '' CHECK (traveller_type IN ('', 'family', 'halal', 'solo', 'couple', 'friends', 'access')),
  body           text NOT NULL CHECK (length(btrim(body)) BETWEEN 1 AND 1000),
  created_at     timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX destination_comments_dest ON destination_comments (destination_id, created_at DESC);

CREATE TABLE comment_helpful (
  comment_id bigint NOT NULL REFERENCES destination_comments(id) ON DELETE CASCADE,
  user_id    uuid   NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  PRIMARY KEY (comment_id, user_id)
);

CREATE TABLE saved_destinations (
  user_id        uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  destination_id int  NOT NULL REFERENCES destinations(id) ON DELETE CASCADE,
  created_at     timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, destination_id)
);

CREATE TABLE saved_businesses (
  user_id     uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  business_id uuid NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  created_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, business_id)
);

-- ---------- trips and day plans ----------
CREATE TABLE trips (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id        uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  destination_id int  NOT NULL REFERENCES destinations(id),
  start_date     date,                       -- both null: an idea with no dates yet
  end_date       date,
  day_count      smallint NOT NULL CHECK (day_count BETWEEN 1 AND 31),
  adults         smallint NOT NULL DEFAULT 2 CHECK (adults BETWEEN 1 AND 20),
  kids           smallint NOT NULL DEFAULT 0 CHECK (kids BETWEEN 0 AND 20),
  checks         text[]   NOT NULL DEFAULT '{}',   -- checklist items ticked off
  created_at     timestamptz NOT NULL DEFAULT now(),
  CHECK ((start_date IS NULL) = (end_date IS NULL)),
  CHECK (end_date IS NULL OR (end_date >= start_date AND day_count = end_date - start_date + 1))
);
CREATE INDEX trips_user ON trips (user_id, start_date);

CREATE TABLE plan_items (
  id          bigserial PRIMARY KEY,
  trip_id     uuid NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  day         smallint NOT NULL CHECK (day BETWEEN 0 AND 30),
  at          time NOT NULL,
  title       text NOT NULL CHECK (length(btrim(title)) BETWEEN 1 AND 120),
  note        text NOT NULL DEFAULT '' CHECK (length(note) <= 200),
  kind        text NOT NULL DEFAULT 'own' CHECK (kind IN ('own', 'stay', 'service', 'photo', 'quiet', 'todo')),
  business_id uuid REFERENCES businesses(id) ON DELETE SET NULL,
  place_id    int  REFERENCES places(id) ON DELETE SET NULL,
  cost_cents  int  NOT NULL DEFAULT 0 CHECK (cost_cents >= 0),
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX plan_items_trip ON plan_items (trip_id, day, at);

-- An item can't sit on a day the trip doesn't have.
CREATE FUNCTION romoa_plan_day_check() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE n smallint;
BEGIN
  SELECT day_count INTO n FROM trips WHERE id = NEW.trip_id;
  IF NEW.day >= n THEN
    RAISE EXCEPTION 'This trip has % days.', n USING ERRCODE = 'check_violation', CONSTRAINT = 'plan_items_day_in_trip';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER plan_items_day_in_trip BEFORE INSERT OR UPDATE OF day, trip_id ON plan_items
  FOR EACH ROW EXECUTE FUNCTION romoa_plan_day_check();

-- Shortening a trip drops the plan for the days that are gone.
CREATE FUNCTION romoa_trip_days_changed() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.day_count < OLD.day_count THEN
    DELETE FROM plan_items WHERE trip_id = NEW.id AND day >= NEW.day_count;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER trips_days_changed AFTER UPDATE OF day_count ON trips
  FOR EACH ROW EXECUTE FUNCTION romoa_trip_days_changed();

-- ---------- search: stays (now with lodges, ratings and needs) ----------
DROP FUNCTION search_stays(text, text[], double precision, double precision, double precision);

CREATE FUNCTION search_stays(p_dest_slug text, p_needs text[], p_lat double precision DEFAULT NULL,
                             p_lng double precision DEFAULT NULL, p_km double precision DEFAULT 10)
RETURNS TABLE (id uuid, name text, kind business_kind, address text, lat double precision, lng double precision,
               currency char(3), from_price_cents int, fit int, needs_verified boolean, photo_url text,
               distance_km double precision, needs_supported text[], rating double precision, review_count int,
               destination_slug text)
LANGUAGE sql STABLE AS $$
  SELECT s.* FROM (
    SELECT b.id, b.name, b.kind, b.address, b.lat, b.lng, b.currency,
           (SELECT min(r.price_cents) FROM rooms r WHERE r.business_id = b.id AND r.is_active) AS from_price_cents,
           romoa_fit_score(p_needs, b.needs_supported) AS fit,
           b.needs_verified,
           (SELECT ph.url FROM business_photos ph WHERE ph.business_id = b.id ORDER BY ph.position, ph.id LIMIT 1) AS photo_url,
           CASE WHEN p_lat IS NOT NULL AND p_lng IS NOT NULL
                THEN round(romoa_km(p_lat, p_lng, b.lat, b.lng)::numeric, 2)::double precision
           END AS distance_km,
           b.needs_supported,
           (SELECT round(avg(v.rating)::numeric, 1)::double precision FROM reviews v WHERE v.business_id = b.id) AS rating,
           (SELECT count(*)::int FROM reviews v WHERE v.business_id = b.id) AS review_count,
           d.slug AS destination_slug
    FROM businesses b
    LEFT JOIN destinations d ON d.id = b.destination_id
    WHERE b.status = 'verified'
      AND romoa_is_stay(b.kind)
      AND (p_dest_slug IS NULL OR d.slug = p_dest_slug)
      AND (p_lat IS NULL OR p_lng IS NULL OR (
            b.lat BETWEEN p_lat - p_km / 111.0 AND p_lat + p_km / 111.0
            AND b.lng BETWEEN p_lng - p_km / (111.0 * greatest(cos(radians(p_lat)), 0.01))
                          AND p_lng + p_km / (111.0 * greatest(cos(radians(p_lat)), 0.01))
            AND romoa_km(p_lat, p_lng, b.lat, b.lng) <= p_km))
      AND EXISTS (SELECT 1 FROM rooms r WHERE r.business_id = b.id AND r.is_active)
  ) s
  ORDER BY s.fit DESC NULLS LAST, s.distance_km NULLS LAST, s.from_price_cents, s.name
$$;

-- ---------- search: services ----------
-- A service's price is its cheapest active offer (stored as "extras").
CREATE FUNCTION search_services(p_dest_slug text, p_needs text[], p_lat double precision DEFAULT NULL,
                                p_lng double precision DEFAULT NULL)
RETURNS TABLE (id uuid, name text, kind business_kind, tagline text, about text, address text,
               lat double precision, lng double precision, currency char(3), from_price_cents int,
               duration_label text, cancellation cancel_policy, fit int, needs_verified boolean, photo_url text,
               distance_km double precision, rating double precision, review_count int, destination_slug text)
LANGUAGE sql STABLE AS $$
  SELECT s.* FROM (
    SELECT b.id, b.name, b.kind, b.tagline, b.about, b.address, b.lat, b.lng, b.currency,
           (SELECT min(e.price_cents) FROM extras e WHERE e.business_id = b.id AND e.is_active) AS from_price_cents,
           b.duration_label, b.cancellation,
           romoa_fit_score(p_needs, b.needs_supported) AS fit,
           b.needs_verified,
           (SELECT ph.url FROM business_photos ph WHERE ph.business_id = b.id ORDER BY ph.position, ph.id LIMIT 1) AS photo_url,
           CASE WHEN p_lat IS NOT NULL AND p_lng IS NOT NULL
                THEN round(romoa_km(p_lat, p_lng, b.lat, b.lng)::numeric, 2)::double precision
           END AS distance_km,
           (SELECT round(avg(v.rating)::numeric, 1)::double precision FROM reviews v WHERE v.business_id = b.id) AS rating,
           (SELECT count(*)::int FROM reviews v WHERE v.business_id = b.id) AS review_count,
           d.slug AS destination_slug
    FROM businesses b
    LEFT JOIN destinations d ON d.id = b.destination_id
    WHERE b.status = 'verified'
      AND NOT romoa_is_stay(b.kind)
      AND (p_dest_slug IS NULL OR d.slug = p_dest_slug)
      AND EXISTS (SELECT 1 FROM extras e WHERE e.business_id = b.id AND e.is_active)
  ) s
  ORDER BY s.fit DESC NULLS LAST, s.distance_km NULLS LAST, s.rating DESC NULLS LAST, s.name
$$;

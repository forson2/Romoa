-- Business tools: a calendar per room (close single nights), deals, updates to travellers
-- (including "fully booked"), page-visit counts for "Views & bookings", and complaints in the help desk.

-- ---------- calendar: close one room on one night ----------
CREATE TABLE room_closed (
  room_id    uuid NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
  day        date NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (room_id, day)
);

-- A room closed on any night of the stay has nothing free.
CREATE OR REPLACE FUNCTION rooms_free(p_room uuid, p_ci date, p_co date) RETURNS int
LANGUAGE sql STABLE AS $$
  SELECT CASE WHEN EXISTS (SELECT 1 FROM room_closed c WHERE c.room_id = r.id AND c.day >= p_ci AND c.day < p_co) THEN 0
    ELSE r.units - (
      SELECT count(*)::int FROM bookings bk
      WHERE bk.room_id = r.id
        AND bk.check_in < p_co AND bk.check_out > p_ci
        AND (bk.status IN ('held', 'checked_in')
             OR (bk.status = 'pending_payment' AND bk.expires_at > now()))
    ) END
  FROM rooms r WHERE r.id = p_room
$$;

-- ---------- deals ----------
-- long_stay: rule = at least this many nights. early_bird: booked at least `rule` days before check-in.
-- last_minute: booked at most `rule` days before check-in. A guest gets the single biggest deal they qualify for.
CREATE TABLE business_deals (
  business_id uuid NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  kind        text NOT NULL CHECK (kind IN ('long_stay', 'early_bird', 'last_minute')),
  is_on       boolean NOT NULL DEFAULT false,
  pct         int NOT NULL CHECK (pct BETWEEN 5 AND 50),
  rule        int NOT NULL CHECK (rule BETWEEN 1 AND 180),
  updated_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (business_id, kind)
);

CREATE FUNCTION romoa_best_deal(p_biz uuid, p_ci date, p_co date, p_today date)
RETURNS TABLE (kind text, pct int) LANGUAGE sql STABLE AS $$
  SELECT d.kind, d.pct FROM business_deals d
  WHERE d.business_id = p_biz AND d.is_on
    AND ((d.kind = 'long_stay' AND p_co - p_ci >= d.rule)
      OR (d.kind = 'early_bird' AND p_ci - p_today >= d.rule)
      OR (d.kind = 'last_minute' AND p_ci - p_today BETWEEN 0 AND d.rule))
  ORDER BY d.pct DESC, d.kind LIMIT 1
$$;

ALTER TABLE bookings
  ADD COLUMN discount_cents int NOT NULL DEFAULT 0 CHECK (discount_cents >= 0),
  ADD COLUMN deal_kind      text NOT NULL DEFAULT '';

-- ---------- updates to travellers ----------
CREATE TABLE business_updates (
  id          bigserial PRIMARY KEY,
  business_id uuid NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  kind        text NOT NULL CHECK (kind IN ('news', 'event', 'offer', 'closed', 'full')),
  body        text NOT NULL CHECK (length(btrim(body)) BETWEEN 3 AND 400),
  full_from   date,
  full_to     date,
  show_until  date NOT NULL,
  notify      boolean NOT NULL DEFAULT false,
  seen        int NOT NULL DEFAULT 0,
  created_at  timestamptz NOT NULL DEFAULT now(),
  ended_at    timestamptz,
  CHECK (kind <> 'full' OR (full_from IS NOT NULL AND full_to IS NOT NULL AND full_to >= full_from))
);
CREATE INDEX business_updates_live ON business_updates (business_id, show_until) WHERE ended_at IS NULL;

-- Is the place marked "fully booked" on any night of p_ci..p_co?
CREATE FUNCTION romoa_fully_booked(p_biz uuid, p_ci date, p_co date) RETURNS boolean
LANGUAGE sql STABLE AS $$
  SELECT EXISTS (SELECT 1 FROM business_updates u WHERE u.business_id = p_biz AND u.kind = 'full' AND u.ended_at IS NULL
                 AND u.full_from < p_co AND u.full_to >= p_ci)
$$;

-- ---------- page visits, counted per day and per way they were found ----------
CREATE TABLE business_views (
  business_id uuid NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  day         date NOT NULL DEFAULT current_date,
  source      text NOT NULL CHECK (source IN ('search', 'explore', 'map', 'fit', 'other')),
  seen        int NOT NULL DEFAULT 0,
  opened      int NOT NULL DEFAULT 0,
  PRIMARY KEY (business_id, day, source)
);


-- ---------- complaints in the help desk ----------
ALTER TABLE help_tickets
  ADD COLUMN mode   text NOT NULL DEFAULT 'question' CHECK (mode IN ('question', 'complaint')),
  ADD COLUMN topic  text NOT NULL DEFAULT '' CHECK (length(topic) <= 40),
  ADD COLUMN wants  text NOT NULL DEFAULT '' CHECK (length(wants) <= 60),
  ADD COLUMN urgent boolean NOT NULL DEFAULT false,
  ADD COLUMN photos text[] NOT NULL DEFAULT '{}' CHECK (cardinality(photos) <= 6);
CREATE INDEX help_tickets_complaints ON help_tickets (urgent DESC, last_at) WHERE status = 'open' AND mode = 'complaint';

-- ---------- create_booking: nightly prices, then the best deal, closed rooms and "fully booked" ----------
CREATE OR REPLACE FUNCTION create_booking(p_traveller uuid, p_room uuid, p_ci date, p_co date, p_guests int, p_extras uuid[] DEFAULT '{}')
RETURNS bookings LANGUAGE plpgsql AS $$
DECLARE
  v_room     rooms;
  v_biz      businesses;
  v_ids      uuid[];
  v_count    int;
  v_extras   int;
  v_nights   int;
  v_deal     text;
  v_pct      int;
  v_discount int := 0;
  v_total    int;
  v_fee      int;
  v_bk       bookings;
BEGIN
  IF p_ci IS NULL OR p_co IS NULL OR p_co <= p_ci THEN
    RAISE EXCEPTION 'invalid_dates' USING HINT = 'Check-out must be after check-in.';
  END IF;
  IF p_ci < current_date THEN
    RAISE EXCEPTION 'invalid_dates' USING HINT = 'Check-in cannot be in the past.';
  END IF;
  IF p_co - p_ci > 60 THEN
    RAISE EXCEPTION 'invalid_dates' USING HINT = 'Stays are limited to 60 nights.';
  END IF;

  SELECT * INTO v_room FROM rooms WHERE id = p_room FOR UPDATE;
  IF NOT FOUND OR NOT v_room.is_active THEN
    RAISE EXCEPTION 'room_not_found' USING HINT = 'This room is not available.';
  END IF;
  SELECT * INTO v_biz FROM businesses WHERE id = v_room.business_id;
  IF v_biz.status <> 'verified' OR v_biz.paused THEN
    RAISE EXCEPTION 'listing_not_bookable' USING HINT = 'This stay is not taking bookings.';
  END IF;
  IF v_biz.owner_id = p_traveller THEN
    RAISE EXCEPTION 'cannot_book_own_listing' USING HINT = 'You cannot book your own listing.';
  END IF;
  IF p_guests IS NULL OR p_guests < 1 OR p_guests > v_room.sleeps THEN
    RAISE EXCEPTION 'too_many_guests' USING HINT = format('This room sleeps up to %s.', v_room.sleeps);
  END IF;
  IF romoa_is_stay(v_biz.kind) AND p_co - p_ci < v_biz.min_nights THEN
    RAISE EXCEPTION 'too_short' USING HINT = format('This stay takes bookings of at least %s nights.', v_biz.min_nights);
  END IF;
  IF EXISTS (SELECT 1 FROM business_closed WHERE business_id = v_biz.id AND day >= p_ci AND day < p_co) THEN
    RAISE EXCEPTION 'room_unavailable' USING HINT = 'The place is closed on some of those dates.';
  END IF;
  IF romoa_fully_booked(v_biz.id, p_ci, p_co) THEN
    RAISE EXCEPTION 'room_unavailable' USING HINT = 'This place is fully booked on some of those dates.';
  END IF;

  v_ids := ARRAY(SELECT DISTINCT x FROM unnest(COALESCE(p_extras, '{}'::uuid[])) x WHERE x IS NOT NULL);
  SELECT count(*), COALESCE(sum(price_cents), 0) INTO v_count, v_extras
  FROM extras WHERE id = ANY (v_ids) AND business_id = v_biz.id AND is_active;
  IF v_count <> cardinality(v_ids) THEN
    RAISE EXCEPTION 'invalid_extras' USING HINT = 'One of the extras is not offered by this stay.';
  END IF;

  IF rooms_free(p_room, p_ci, p_co) < 1 THEN
    RAISE EXCEPTION 'room_unavailable' USING HINT = 'This room is fully booked for those dates.';
  END IF;

  SELECT sum(romoa_night_price(v_room.price_cents, d::date, v_biz.weekend_pct, v_biz.season_pct, v_biz.season_from, v_biz.season_to))::int
  INTO v_nights FROM generate_series(p_ci, p_co - 1, interval '1 day') d;

  -- Deals take money off the nights only, never off extras.
  SELECT bd.kind, bd.pct INTO v_deal, v_pct FROM romoa_best_deal(v_biz.id, p_ci, p_co, current_date) bd;
  IF v_deal IS NOT NULL THEN
    v_discount := round(v_nights * v_pct / 100.0)::int;
  END IF;

  v_total := v_nights - v_discount + v_extras;
  v_fee := romoa_fee(v_total);

  INSERT INTO bookings (ref, traveller_id, business_id, room_id, check_in, check_out, guests, currency,
                        room_price_cents, extras_cents, total_cents, fee_cents, payout_cents, expires_at,
                        discount_cents, deal_kind)
  VALUES (romoa_new_ref(), p_traveller, v_biz.id, v_room.id, p_ci, p_co, p_guests, v_biz.currency,
          v_room.price_cents, v_extras, v_total, v_fee, v_total - v_fee, now() + interval '15 minutes',
          v_discount, COALESCE(v_deal, ''))
  RETURNING * INTO v_bk;

  INSERT INTO booking_extras (booking_id, extra_id, name, price_cents)
  SELECT v_bk.id, e.id, e.name, e.price_cents FROM extras e WHERE e.id = ANY (v_ids);

  PERFORM romoa_log(v_bk.id, NULL, 'pending_payment', p_traveller,
                    CASE WHEN v_deal IS NULL THEN 'Booking created' ELSE format('Booking created with a %s%% %s deal', v_pct, replace(v_deal, '_', ' ')) END);
  RETURN v_bk;
END $$;

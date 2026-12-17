-- Romoa: initial schema.
-- Money rules (prices, availability, held payments, refunds, payouts) live here,
-- inside the database, so every client (website, app, admin) gets the same answers.
-- All amounts are integer minor units (cents).

-- citext is a trusted extension: a normal database owner can install it (no superuser needed).
CREATE EXTENSION IF NOT EXISTS citext;

-- ---------- types ----------
CREATE TYPE user_role      AS ENUM ('traveller', 'business', 'admin');
CREATE TYPE business_kind  AS ENUM ('hotel', 'guesthouse', 'apartment', 'spa', 'beauty', 'photographer', 'guide', 'driver');
CREATE TYPE listing_status AS ENUM ('draft', 'pending_review', 'verified', 'suspended');
CREATE TYPE cancel_policy  AS ENUM ('free_3_days', 'free_7_days', 'non_refundable');
CREATE TYPE booking_status AS ENUM ('pending_payment', 'held', 'checked_in', 'completed', 'cancelled', 'refunded', 'expired');
CREATE TYPE payment_status AS ENUM ('held', 'released', 'refunded', 'partially_refunded');

-- The six "Fit For Me" needs.
CREATE FUNCTION romoa_valid_needs(p text[]) RETURNS boolean
LANGUAGE sql IMMUTABLE AS $$
  SELECT p <@ ARRAY['kids', 'halal', 'stepfree', 'solo', 'quiet', 'vegan']::text[]
$$;

CREATE FUNCTION romoa_touch() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END $$;

-- ---------- people ----------
CREATE TABLE users (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email         citext NOT NULL UNIQUE CHECK (email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  phone         text,
  full_name     text NOT NULL CHECK (length(btrim(full_name)) BETWEEN 1 AND 120),
  password_hash text NOT NULL,
  role          user_role NOT NULL DEFAULT 'traveller',
  needs         text[] NOT NULL DEFAULT '{}' CHECK (romoa_valid_needs(needs)),
  created_at    timestamptz NOT NULL DEFAULT now()
);

-- ---------- places ----------
CREATE TABLE destinations (
  id        serial PRIMARY KEY,
  slug      text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9-]+$'),
  name      text NOT NULL,
  country   text NOT NULL,
  city      text NOT NULL,
  summary   text NOT NULL DEFAULT '',
  lat       double precision NOT NULL CHECK (lat BETWEEN -90 AND 90),
  lng       double precision NOT NULL CHECK (lng BETWEEN -180 AND 180),
  emergency jsonb NOT NULL DEFAULT '[]',   -- [{"label": "Police", "number": "110"}]
  know      jsonb NOT NULL DEFAULT '[]'    -- [{"label": "Currency", "value": "Japanese yen"}]
);

-- ---------- businesses and what they sell ----------
CREATE TABLE businesses (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id         uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  destination_id   int REFERENCES destinations(id),
  kind             business_kind NOT NULL,
  name             text NOT NULL CHECK (length(btrim(name)) BETWEEN 2 AND 120),
  about            text NOT NULL DEFAULT '' CHECK (length(about) <= 4000),
  address          text NOT NULL DEFAULT '',
  lat              double precision CHECK (lat BETWEEN -90 AND 90),
  lng              double precision CHECK (lng BETWEEN -180 AND 180),
  status           listing_status NOT NULL DEFAULT 'draft',
  needs_supported  text[] NOT NULL DEFAULT '{}' CHECK (romoa_valid_needs(needs_supported)),
  needs_verified   boolean NOT NULL DEFAULT false,  -- true once Romoa has checked in person
  check_in_time    time NOT NULL DEFAULT '14:00',
  check_out_time   time NOT NULL DEFAULT '11:00',
  cancellation     cancel_policy NOT NULL DEFAULT 'free_3_days',
  currency         char(3) NOT NULL DEFAULT 'USD' CHECK (currency ~ '^[A-Z]{3}$'),
  created_at       timestamptz NOT NULL DEFAULT now(),
  submitted_at     timestamptz,
  verified_at      timestamptz,
  CHECK ((lat IS NULL) = (lng IS NULL)),
  CHECK (status IN ('draft') OR (lat IS NOT NULL AND destination_id IS NOT NULL))
);
CREATE INDEX businesses_dest_status ON businesses (destination_id, status);
CREATE INDEX businesses_owner ON businesses (owner_id);
CREATE INDEX businesses_geo ON businesses (lat, lng) WHERE status = 'verified';

-- Changing the needs a business claims removes the "checked in person" mark.
CREATE FUNCTION romoa_needs_changed() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.needs_supported IS DISTINCT FROM OLD.needs_supported THEN
    NEW.needs_verified := false;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER businesses_needs_changed BEFORE UPDATE OF needs_supported ON businesses
  FOR EACH ROW EXECUTE FUNCTION romoa_needs_changed();

CREATE TABLE business_photos (
  id          bigserial PRIMARY KEY,
  business_id uuid NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  url         text NOT NULL CHECK (url ~ '^https://'),
  position    int NOT NULL DEFAULT 0
);
CREATE INDEX business_photos_biz ON business_photos (business_id, position);

CREATE TABLE rooms (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  name        text NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 120),
  description text NOT NULL DEFAULT '',
  sleeps      int NOT NULL CHECK (sleeps BETWEEN 1 AND 20),
  units       int NOT NULL DEFAULT 1 CHECK (units BETWEEN 1 AND 500),  -- how many identical rooms
  price_cents int NOT NULL CHECK (price_cents > 0),                    -- per night
  is_active   boolean NOT NULL DEFAULT true
);
CREATE INDEX rooms_biz ON rooms (business_id);

CREATE TABLE extras (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  name        text NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 120),
  price_cents int NOT NULL CHECK (price_cents >= 0),                   -- once per booking
  is_active   boolean NOT NULL DEFAULT true
);
CREATE INDEX extras_biz ON extras (business_id);

-- ---------- platform settings ----------
CREATE TABLE settings (
  key   text PRIMARY KEY,
  value jsonb NOT NULL
);
INSERT INTO settings (key, value) VALUES ('platform_fee_bps', '1000');  -- 10.00%

CREATE FUNCTION romoa_fee(p_amount int) RETURNS int
LANGUAGE sql STABLE AS $$
  SELECT round(p_amount * COALESCE((SELECT (value #>> '{}')::int FROM settings WHERE key = 'platform_fee_bps'), 1000) / 10000.0)::int
$$;

-- ---------- bookings and money ----------
CREATE TABLE bookings (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ref              text NOT NULL UNIQUE,
  traveller_id     uuid NOT NULL REFERENCES users(id),
  business_id      uuid NOT NULL REFERENCES businesses(id),
  room_id          uuid NOT NULL REFERENCES rooms(id),
  check_in         date NOT NULL,
  check_out        date NOT NULL,
  nights           int GENERATED ALWAYS AS (check_out - check_in) STORED,
  guests           int NOT NULL CHECK (guests > 0),
  status           booking_status NOT NULL DEFAULT 'pending_payment',
  currency         char(3) NOT NULL,
  room_price_cents int NOT NULL CHECK (room_price_cents > 0),
  extras_cents     int NOT NULL DEFAULT 0 CHECK (extras_cents >= 0),
  total_cents      int NOT NULL CHECK (total_cents > 0),
  refund_cents     int NOT NULL DEFAULT 0,
  fee_cents        int NOT NULL CHECK (fee_cents >= 0),
  payout_cents     int NOT NULL CHECK (payout_cents >= 0),
  expires_at       timestamptz,
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now(),
  CHECK (check_out > check_in),
  CHECK (refund_cents BETWEEN 0 AND total_cents),
  CHECK (fee_cents + payout_cents + refund_cents <= total_cents)
);
CREATE INDEX bookings_room_dates ON bookings (room_id, check_in, check_out)
  WHERE status IN ('pending_payment', 'held', 'checked_in');
CREATE INDEX bookings_traveller ON bookings (traveller_id, created_at DESC);
CREATE INDEX bookings_business ON bookings (business_id, check_in);
CREATE TRIGGER bookings_touch BEFORE UPDATE ON bookings FOR EACH ROW EXECUTE FUNCTION romoa_touch();

CREATE TABLE booking_extras (
  booking_id  uuid NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
  extra_id    uuid NOT NULL REFERENCES extras(id),
  name        text NOT NULL,
  price_cents int NOT NULL,
  PRIMARY KEY (booking_id, extra_id)
);

CREATE TABLE payments (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id   uuid NOT NULL REFERENCES bookings(id),
  provider     text NOT NULL CHECK (provider IN ('test', 'mpesa', 'card')),
  provider_ref text NOT NULL,
  amount_cents int NOT NULL CHECK (amount_cents > 0),
  status       payment_status NOT NULL DEFAULT 'held',
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now(),
  UNIQUE (provider, provider_ref)
);
CREATE INDEX payments_booking ON payments (booking_id);
CREATE TRIGGER payments_touch BEFORE UPDATE ON payments FOR EACH ROW EXECUTE FUNCTION romoa_touch();

CREATE TABLE booking_events (
  id          bigserial PRIMARY KEY,
  booking_id  uuid NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
  from_status booking_status,
  to_status   booking_status NOT NULL,
  actor_id    uuid REFERENCES users(id),
  note        text NOT NULL DEFAULT '',
  at          timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX booking_events_booking ON booking_events (booking_id, at);

-- ---------- helpers ----------
CREATE FUNCTION romoa_new_ref() RETURNS text LANGUAGE plpgsql AS $$
DECLARE v text;
BEGIN
  LOOP
    v := 'RM-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 7));
    EXIT WHEN NOT EXISTS (SELECT 1 FROM bookings WHERE ref = v);
  END LOOP;
  RETURN v;
END $$;

-- Great-circle distance in km (haversine). Plain SQL, so no superuser-only extension is needed.
CREATE FUNCTION romoa_km(p_lat1 double precision, p_lng1 double precision, p_lat2 double precision, p_lng2 double precision)
RETURNS double precision LANGUAGE sql IMMUTABLE PARALLEL SAFE AS $$
  SELECT 2 * 6371.0088 * asin(least(1, sqrt(
    power(sin(radians(p_lat2 - p_lat1) / 2), 2)
    + cos(radians(p_lat1)) * cos(radians(p_lat2)) * power(sin(radians(p_lng2 - p_lng1) / 2), 2))))
$$;

-- 55% with no needs met, 100% with all met, NULL when the traveller set no needs.
CREATE FUNCTION romoa_fit_score(p_needs text[], p_supported text[]) RETURNS int
LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE
    WHEN cardinality(COALESCE(p_needs, '{}')) = 0 THEN NULL
    ELSE round(55 + 45.0
      * (SELECT count(DISTINCT n) FROM unnest(p_needs) n WHERE n = ANY (COALESCE(p_supported, '{}')))
      / (SELECT count(DISTINCT n) FROM unnest(p_needs) n))::int
  END
$$;

-- How many units of a room are still free for [check_in, check_out).
CREATE FUNCTION rooms_free(p_room uuid, p_ci date, p_co date) RETURNS int
LANGUAGE sql STABLE AS $$
  SELECT r.units - (
    SELECT count(*)::int FROM bookings bk
    WHERE bk.room_id = r.id
      AND bk.check_in < p_co AND bk.check_out > p_ci
      AND (bk.status IN ('held', 'checked_in')
           OR (bk.status = 'pending_payment' AND bk.expires_at > now()))
  )
  FROM rooms r WHERE r.id = p_room
$$;

-- Refund owed when a traveller cancels a paid booking on p_today.
CREATE FUNCTION romoa_refund_for(p_policy cancel_policy, p_check_in date, p_today date, p_total int) RETURNS int
LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE p_policy
    WHEN 'free_3_days' THEN CASE WHEN p_check_in - p_today >= 3 THEN p_total ELSE 0 END
    WHEN 'free_7_days' THEN CASE WHEN p_check_in - p_today >= 7 THEN p_total ELSE 0 END
    ELSE 0
  END
$$;

CREATE FUNCTION romoa_log(p_booking uuid, p_from booking_status, p_to booking_status, p_actor uuid, p_note text)
RETURNS void LANGUAGE sql AS $$
  INSERT INTO booking_events (booking_id, from_status, to_status, actor_id, note)
  VALUES (p_booking, p_from, p_to, p_actor, COALESCE(p_note, ''))
$$;

CREATE FUNCTION romoa_require_admin(p_actor uuid) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM users WHERE id = p_actor AND role = 'admin') THEN
    RAISE EXCEPTION 'forbidden' USING HINT = 'Admins only.';
  END IF;
END $$;

-- ---------- booking lifecycle ----------
-- Errors are raised with a short code as the message (see app/errors.py).

CREATE FUNCTION create_booking(p_traveller uuid, p_room uuid, p_ci date, p_co date, p_guests int, p_extras uuid[] DEFAULT '{}')
RETURNS bookings LANGUAGE plpgsql AS $$
DECLARE
  v_room   rooms;
  v_biz    businesses;
  v_ids    uuid[];
  v_count  int;
  v_extras int;
  v_total  int;
  v_fee    int;
  v_bk     bookings;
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

  -- Lock the room so two people cannot take its last unit at the same moment.
  SELECT * INTO v_room FROM rooms WHERE id = p_room FOR UPDATE;
  IF NOT FOUND OR NOT v_room.is_active THEN
    RAISE EXCEPTION 'room_not_found' USING HINT = 'This room is not available.';
  END IF;
  SELECT * INTO v_biz FROM businesses WHERE id = v_room.business_id;
  IF v_biz.status <> 'verified' THEN
    RAISE EXCEPTION 'listing_not_bookable' USING HINT = 'This stay is not taking bookings.';
  END IF;
  IF v_biz.owner_id = p_traveller THEN
    RAISE EXCEPTION 'cannot_book_own_listing' USING HINT = 'You cannot book your own listing.';
  END IF;
  IF p_guests IS NULL OR p_guests < 1 OR p_guests > v_room.sleeps THEN
    RAISE EXCEPTION 'too_many_guests' USING HINT = format('This room sleeps up to %s.', v_room.sleeps);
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

  v_total := v_room.price_cents * (p_co - p_ci) + v_extras;
  v_fee := romoa_fee(v_total);

  INSERT INTO bookings (ref, traveller_id, business_id, room_id, check_in, check_out, guests, currency,
                        room_price_cents, extras_cents, total_cents, fee_cents, payout_cents, expires_at)
  VALUES (romoa_new_ref(), p_traveller, v_biz.id, v_room.id, p_ci, p_co, p_guests, v_biz.currency,
          v_room.price_cents, v_extras, v_total, v_fee, v_total - v_fee, now() + interval '15 minutes')
  RETURNING * INTO v_bk;

  INSERT INTO booking_extras (booking_id, extra_id, name, price_cents)
  SELECT v_bk.id, e.id, e.name, e.price_cents FROM extras e WHERE e.id = ANY (v_ids);

  PERFORM romoa_log(v_bk.id, NULL, 'pending_payment', p_traveller, 'Booking created');
  RETURN v_bk;
END $$;

-- Called when a payment provider confirms the money arrived. Safe to call twice.
CREATE FUNCTION confirm_payment(p_booking uuid, p_provider text, p_provider_ref text, p_amount int)
RETURNS bookings LANGUAGE plpgsql AS $$
DECLARE
  v_bk bookings;
BEGIN
  SELECT * INTO v_bk FROM bookings WHERE id = p_booking FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'booking_not_found' USING HINT = 'Booking not found.';
  END IF;
  IF EXISTS (SELECT 1 FROM payments WHERE provider = p_provider AND provider_ref = p_provider_ref AND booking_id = p_booking) THEN
    RETURN v_bk;  -- same confirmation delivered twice
  END IF;
  IF v_bk.status <> 'pending_payment' THEN
    RAISE EXCEPTION 'invalid_state' USING HINT = 'This booking is not waiting for payment.';
  END IF;
  IF p_amount <> v_bk.total_cents THEN
    RAISE EXCEPTION 'amount_mismatch' USING HINT = 'The amount paid does not match the booking total.';
  END IF;
  IF v_bk.expires_at <= now() THEN
    -- Late payment: accept only if the room is still free for these dates.
    IF rooms_free(v_bk.room_id, v_bk.check_in, v_bk.check_out) < 1 THEN
      UPDATE bookings SET status = 'expired', fee_cents = 0, payout_cents = 0 WHERE id = p_booking;
      PERFORM romoa_log(p_booking, 'pending_payment', 'expired', NULL, 'Paid after the hold ran out and the room was taken');
      RAISE EXCEPTION 'booking_expired' USING HINT = 'The booking expired and the room was taken.';
    END IF;
  END IF;

  INSERT INTO payments (booking_id, provider, provider_ref, amount_cents, status)
  VALUES (p_booking, p_provider, p_provider_ref, p_amount, 'held');
  UPDATE bookings SET status = 'held', expires_at = NULL WHERE id = p_booking RETURNING * INTO v_bk;
  PERFORM romoa_log(p_booking, 'pending_payment', 'held', v_bk.traveller_id, 'Payment held by Romoa');
  RETURN v_bk;
END $$;

-- Test-mode payment, used until the licensed payment partner is connected.
CREATE FUNCTION pay_booking_test(p_booking uuid, p_actor uuid)
RETURNS bookings LANGUAGE plpgsql AS $$
DECLARE
  v_bk bookings;
BEGIN
  SELECT * INTO v_bk FROM bookings WHERE id = p_booking;
  IF NOT FOUND OR v_bk.traveller_id <> p_actor THEN
    RAISE EXCEPTION 'booking_not_found' USING HINT = 'Booking not found.';
  END IF;
  RETURN confirm_payment(p_booking, 'test', 'test-' || gen_random_uuid(), v_bk.total_cents);
END $$;

CREATE FUNCTION cancel_booking(p_booking uuid, p_actor uuid)
RETURNS bookings LANGUAGE plpgsql AS $$
DECLARE
  v_bk     bookings;
  v_policy cancel_policy;
  v_refund int;
  v_fee    int;
BEGIN
  SELECT * INTO v_bk FROM bookings WHERE id = p_booking FOR UPDATE;
  IF NOT FOUND OR v_bk.traveller_id <> p_actor THEN
    RAISE EXCEPTION 'booking_not_found' USING HINT = 'Booking not found.';
  END IF;

  IF v_bk.status = 'pending_payment' THEN
    UPDATE bookings SET status = 'cancelled', fee_cents = 0, payout_cents = 0, expires_at = NULL
    WHERE id = p_booking RETURNING * INTO v_bk;
    PERFORM romoa_log(p_booking, 'pending_payment', 'cancelled', p_actor, 'Cancelled before payment');
    RETURN v_bk;
  END IF;

  IF v_bk.status <> 'held' THEN
    RAISE EXCEPTION 'invalid_state' USING HINT = 'This booking can no longer be cancelled.';
  END IF;

  SELECT cancellation INTO v_policy FROM businesses WHERE id = v_bk.business_id;
  v_refund := romoa_refund_for(v_policy, v_bk.check_in, current_date, v_bk.total_cents);
  v_fee := romoa_fee(v_bk.total_cents - v_refund);

  UPDATE bookings
  SET status = 'cancelled', refund_cents = v_refund, fee_cents = v_fee,
      payout_cents = v_bk.total_cents - v_refund - v_fee
  WHERE id = p_booking RETURNING * INTO v_bk;

  UPDATE payments
  SET status = CASE WHEN v_refund = 0 THEN 'released'::payment_status
                    WHEN v_refund = v_bk.total_cents THEN 'refunded'::payment_status
                    ELSE 'partially_refunded'::payment_status END
  WHERE booking_id = p_booking AND status = 'held';

  PERFORM romoa_log(p_booking, 'held', 'cancelled', p_actor,
                    format('Cancelled by traveller, refund %s', v_refund));
  RETURN v_bk;
END $$;

CREATE FUNCTION check_in_booking(p_booking uuid, p_actor uuid)
RETURNS bookings LANGUAGE plpgsql AS $$
DECLARE
  v_bk bookings;
BEGIN
  SELECT bk.* INTO v_bk FROM bookings bk JOIN businesses b ON b.id = bk.business_id
  WHERE bk.id = p_booking AND b.owner_id = p_actor FOR UPDATE OF bk;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'booking_not_found' USING HINT = 'Booking not found.';
  END IF;
  IF v_bk.status <> 'held' THEN
    RAISE EXCEPTION 'invalid_state' USING HINT = 'Only paid bookings can be checked in.';
  END IF;
  IF current_date < v_bk.check_in OR current_date >= v_bk.check_out THEN
    RAISE EXCEPTION 'too_early' USING HINT = 'Guests can only be checked in during their stay.';
  END IF;
  UPDATE bookings SET status = 'checked_in' WHERE id = p_booking RETURNING * INTO v_bk;
  PERFORM romoa_log(p_booking, 'held', 'checked_in', p_actor, 'Guest checked in');
  RETURN v_bk;
END $$;

CREATE FUNCTION complete_booking(p_booking uuid, p_actor uuid)
RETURNS bookings LANGUAGE plpgsql AS $$
DECLARE
  v_bk bookings;
BEGIN
  SELECT bk.* INTO v_bk FROM bookings bk JOIN businesses b ON b.id = bk.business_id
  WHERE bk.id = p_booking AND b.owner_id = p_actor FOR UPDATE OF bk;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'booking_not_found' USING HINT = 'Booking not found.';
  END IF;
  IF v_bk.status <> 'checked_in' THEN
    RAISE EXCEPTION 'invalid_state' USING HINT = 'Only checked-in stays can be completed.';
  END IF;
  IF current_date < v_bk.check_out THEN
    RAISE EXCEPTION 'too_early' USING HINT = 'A stay can be completed from its check-out date.';
  END IF;
  UPDATE bookings SET status = 'completed' WHERE id = p_booking RETURNING * INTO v_bk;
  UPDATE payments SET status = 'released' WHERE booking_id = p_booking AND status = 'held';
  PERFORM romoa_log(p_booking, 'checked_in', 'completed', p_actor, 'Stay completed, payout released');
  RETURN v_bk;
END $$;

-- Admin refunds in full, e.g. when the business did not honour the booking.
CREATE FUNCTION admin_refund_booking(p_booking uuid, p_admin uuid, p_note text)
RETURNS bookings LANGUAGE plpgsql AS $$
DECLARE
  v_bk   bookings;
  v_from booking_status;
BEGIN
  PERFORM romoa_require_admin(p_admin);
  SELECT * INTO v_bk FROM bookings WHERE id = p_booking FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'booking_not_found' USING HINT = 'Booking not found.';
  END IF;
  IF v_bk.status NOT IN ('held', 'checked_in') THEN
    RAISE EXCEPTION 'invalid_state' USING HINT = 'Only paid, unfinished bookings can be refunded.';
  END IF;
  v_from := v_bk.status;
  UPDATE bookings SET status = 'refunded', refund_cents = total_cents, fee_cents = 0, payout_cents = 0
  WHERE id = p_booking RETURNING * INTO v_bk;
  UPDATE payments SET status = 'refunded' WHERE booking_id = p_booking AND status = 'held';
  PERFORM romoa_log(p_booking, v_from, 'refunded', p_admin, COALESCE(NULLIF(btrim(p_note), ''), 'Refunded by Romoa'));
  RETURN v_bk;
END $$;

-- Run every few minutes by a background job.
CREATE FUNCTION expire_pending_bookings() RETURNS int LANGUAGE plpgsql AS $$
DECLARE
  v_n int;
BEGIN
  WITH gone AS (
    UPDATE bookings SET status = 'expired', fee_cents = 0, payout_cents = 0
    WHERE status = 'pending_payment' AND expires_at <= now()
    RETURNING id
  ), logged AS (
    INSERT INTO booking_events (booking_id, from_status, to_status, note)
    SELECT id, 'pending_payment', 'expired', 'Not paid in time' FROM gone
    RETURNING 1
  )
  SELECT count(*) INTO v_n FROM logged;
  RETURN v_n;
END $$;

-- ---------- listing lifecycle ----------
CREATE FUNCTION submit_listing(p_business uuid, p_actor uuid)
RETURNS businesses LANGUAGE plpgsql AS $$
DECLARE
  v_b businesses;
BEGIN
  SELECT * INTO v_b FROM businesses WHERE id = p_business AND owner_id = p_actor FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'listing_not_found' USING HINT = 'Listing not found.';
  END IF;
  IF v_b.status <> 'draft' THEN
    RAISE EXCEPTION 'invalid_state' USING HINT = 'Only draft listings can be submitted.';
  END IF;
  IF v_b.destination_id IS NULL OR v_b.lat IS NULL THEN
    RAISE EXCEPTION 'listing_incomplete' USING HINT = 'Add your location.';
  END IF;
  IF length(btrim(v_b.about)) < 20 THEN
    RAISE EXCEPTION 'listing_incomplete' USING HINT = 'Write at least 20 characters about your place.';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM business_photos WHERE business_id = p_business) THEN
    RAISE EXCEPTION 'listing_incomplete' USING HINT = 'Add at least one photo.';
  END IF;
  IF v_b.kind IN ('hotel', 'guesthouse', 'apartment')
     AND NOT EXISTS (SELECT 1 FROM rooms WHERE business_id = p_business AND is_active) THEN
    RAISE EXCEPTION 'listing_incomplete' USING HINT = 'Add at least one room.';
  END IF;
  UPDATE businesses SET status = 'pending_review', submitted_at = now()
  WHERE id = p_business RETURNING * INTO v_b;
  RETURN v_b;
END $$;

CREATE FUNCTION verify_listing(p_business uuid, p_admin uuid, p_needs_checked boolean)
RETURNS businesses LANGUAGE plpgsql AS $$
DECLARE
  v_b businesses;
BEGIN
  PERFORM romoa_require_admin(p_admin);
  UPDATE businesses
  SET status = 'verified', verified_at = now(), needs_verified = COALESCE(p_needs_checked, false)
  WHERE id = p_business AND status IN ('pending_review', 'suspended')
  RETURNING * INTO v_b;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'invalid_state' USING HINT = 'Only listings waiting for review or suspended can be verified.';
  END IF;
  RETURN v_b;
END $$;

CREATE FUNCTION suspend_listing(p_business uuid, p_admin uuid)
RETURNS businesses LANGUAGE plpgsql AS $$
DECLARE
  v_b businesses;
BEGIN
  PERFORM romoa_require_admin(p_admin);
  UPDATE businesses SET status = 'suspended'
  WHERE id = p_business AND status <> 'suspended'
  RETURNING * INTO v_b;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'listing_not_found' USING HINT = 'Listing not found or already suspended.';
  END IF;
  RETURN v_b;
END $$;

-- ---------- search ----------
-- Verified stays in a destination and/or near a point, ranked by fit for the traveller's needs.
CREATE FUNCTION search_stays(p_dest_slug text, p_needs text[], p_lat double precision DEFAULT NULL,
                             p_lng double precision DEFAULT NULL, p_km double precision DEFAULT 10)
RETURNS TABLE (id uuid, name text, kind business_kind, address text, lat double precision, lng double precision,
               currency char(3), from_price_cents int, fit int, needs_verified boolean, photo_url text,
               distance_km double precision)
LANGUAGE sql STABLE AS $$
  SELECT s.* FROM (
    SELECT b.id, b.name, b.kind, b.address, b.lat, b.lng, b.currency,
           (SELECT min(r.price_cents) FROM rooms r WHERE r.business_id = b.id AND r.is_active) AS from_price_cents,
           romoa_fit_score(p_needs, b.needs_supported) AS fit,
           b.needs_verified,
           (SELECT ph.url FROM business_photos ph WHERE ph.business_id = b.id ORDER BY ph.position, ph.id LIMIT 1) AS photo_url,
           CASE WHEN p_lat IS NOT NULL AND p_lng IS NOT NULL
                THEN round(romoa_km(p_lat, p_lng, b.lat, b.lng)::numeric, 2)::double precision
           END AS distance_km
    FROM businesses b
    LEFT JOIN destinations d ON d.id = b.destination_id
    WHERE b.status = 'verified'
      AND b.kind IN ('hotel', 'guesthouse', 'apartment')
      AND (p_dest_slug IS NULL OR d.slug = p_dest_slug)
      -- a cheap box around the point (uses the index), then the exact distance
      AND (p_lat IS NULL OR p_lng IS NULL OR (
            b.lat BETWEEN p_lat - p_km / 111.0 AND p_lat + p_km / 111.0
            AND b.lng BETWEEN p_lng - p_km / (111.0 * greatest(cos(radians(p_lat)), 0.01))
                          AND p_lng + p_km / (111.0 * greatest(cos(radians(p_lat)), 0.01))
            AND romoa_km(p_lat, p_lng, b.lat, b.lng) <= p_km))
      AND EXISTS (SELECT 1 FROM rooms r WHERE r.business_id = b.id AND r.is_active)
  ) s
  ORDER BY s.fit DESC NULLS LAST, s.distance_km NULLS LAST, s.from_price_cents, s.name
$$;

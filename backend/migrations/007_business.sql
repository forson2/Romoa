-- Business side: requests to answer, check-in codes, messages, prices by date, team, reports.

-- ---------- listing settings ----------
ALTER TABLE businesses
  ADD COLUMN min_nights   int NOT NULL DEFAULT 1 CHECK (min_nights BETWEEN 1 AND 30),
  ADD COLUMN weekend_pct  int NOT NULL DEFAULT 0 CHECK (weekend_pct BETWEEN 0 AND 100),
  ADD COLUMN season_pct   int NOT NULL DEFAULT 0 CHECK (season_pct BETWEEN 0 AND 100),
  ADD COLUMN season_from  text NOT NULL DEFAULT '12-15' CHECK (season_from ~ '^\d\d-\d\d$'),
  ADD COLUMN season_to    text NOT NULL DEFAULT '01-05' CHECK (season_to ~ '^\d\d-\d\d$'),
  ADD COLUMN paused       boolean NOT NULL DEFAULT false,
  ADD COLUMN phone        text NOT NULL DEFAULT '';

-- Photos uploaded through the app live on our own server (/media/...).
ALTER TABLE business_photos DROP CONSTRAINT IF EXISTS business_photos_url_check;
ALTER TABLE business_photos ADD CONSTRAINT business_photos_url_check CHECK (url ~ '^(https://|/media/)');

-- Days a listing takes no bookings.
CREATE TABLE business_closed (
  business_id uuid NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  day         date NOT NULL,
  PRIMARY KEY (business_id, day)
);

-- Is p_day inside the yearly season p_from..p_to ('MM-DD'), which may wrap over New Year?
CREATE FUNCTION romoa_in_season(p_day date, p_from text, p_to text) RETURNS boolean
LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE WHEN p_from <= p_to THEN to_char(p_day, 'MM-DD') BETWEEN p_from AND p_to
              ELSE to_char(p_day, 'MM-DD') >= p_from OR to_char(p_day, 'MM-DD') <= p_to END
$$;

-- Price of one night starting on p_day: Friday and Saturday nights and the season can cost more.
CREATE FUNCTION romoa_night_price(p_base int, p_day date, p_weekend int, p_season int, p_from text, p_to text) RETURNS int
LANGUAGE sql IMMUTABLE AS $$
  SELECT round(p_base
    * (1 + CASE WHEN extract(isodow FROM p_day) IN (5, 6) THEN p_weekend ELSE 0 END / 100.0)
    * (1 + CASE WHEN romoa_in_season(p_day, p_from, p_to) THEN p_season ELSE 0 END / 100.0))::int
$$;

-- ---------- bookings: answer, code, no-show ----------
ALTER TABLE bookings
  ADD COLUMN accepted_at    timestamptz,
  ADD COLUMN answer_by      timestamptz,
  ADD COLUMN decline_reason text NOT NULL DEFAULT '',
  ADD COLUMN no_show        boolean NOT NULL DEFAULT false,
  ADD COLUMN checkin_code   text NOT NULL DEFAULT lpad(floor(random() * 10000)::int::text, 4, '0');

-- Bookings made before this change were already confirmed.
UPDATE bookings SET accepted_at = created_at WHERE status <> 'pending_payment';

-- Once paid, the business has 24 hours to accept.
CREATE FUNCTION romoa_answer_window() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.status = 'held' AND OLD.status = 'pending_payment' AND NEW.accepted_at IS NULL THEN
    NEW.answer_by := now() + interval '24 hours';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER bookings_answer_window BEFORE UPDATE OF status ON bookings
  FOR EACH ROW EXECUTE FUNCTION romoa_answer_window();

-- create_booking again, now with prices by date, shortest stay, closed days and paused listings.
CREATE OR REPLACE FUNCTION create_booking(p_traveller uuid, p_room uuid, p_ci date, p_co date, p_guests int, p_extras uuid[] DEFAULT '{}')
RETURNS bookings LANGUAGE plpgsql AS $$
DECLARE
  v_room   rooms;
  v_biz    businesses;
  v_ids    uuid[];
  v_count  int;
  v_extras int;
  v_nights int;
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
  v_total := v_nights + v_extras;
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

-- Business says yes.
CREATE FUNCTION accept_booking(p_booking uuid, p_owner uuid, p_actor uuid)
RETURNS bookings LANGUAGE plpgsql AS $$
DECLARE v_bk bookings;
BEGIN
  SELECT bk.* INTO v_bk FROM bookings bk JOIN businesses b ON b.id = bk.business_id
  WHERE bk.id = p_booking AND b.owner_id = p_owner FOR UPDATE OF bk;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'booking_not_found' USING HINT = 'Booking not found.';
  END IF;
  IF v_bk.status <> 'held' OR v_bk.accepted_at IS NOT NULL THEN
    RAISE EXCEPTION 'invalid_state' USING HINT = 'This request was already answered.';
  END IF;
  UPDATE bookings SET accepted_at = now(), answer_by = NULL WHERE id = p_booking RETURNING * INTO v_bk;
  PERFORM romoa_log(p_booking, 'held', 'held', p_actor, 'Accepted by the business');
  RETURN v_bk;
END $$;

-- Business says no (or never answers): the traveller gets everything back.
CREATE FUNCTION decline_booking(p_booking uuid, p_owner uuid, p_actor uuid, p_reason text)
RETURNS bookings LANGUAGE plpgsql AS $$
DECLARE v_bk bookings;
BEGIN
  SELECT bk.* INTO v_bk FROM bookings bk JOIN businesses b ON b.id = bk.business_id
  WHERE bk.id = p_booking AND (p_owner IS NULL OR b.owner_id = p_owner) FOR UPDATE OF bk;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'booking_not_found' USING HINT = 'Booking not found.';
  END IF;
  IF v_bk.status <> 'held' OR v_bk.accepted_at IS NOT NULL THEN
    RAISE EXCEPTION 'invalid_state' USING HINT = 'Only requests waiting for an answer can be declined.';
  END IF;
  UPDATE bookings
  SET status = 'refunded', refund_cents = total_cents, fee_cents = 0, payout_cents = 0, answer_by = NULL,
      decline_reason = left(COALESCE(NULLIF(btrim(p_reason), ''), 'Not available'), 80)
  WHERE id = p_booking RETURNING * INTO v_bk;
  UPDATE payments SET status = 'refunded' WHERE booking_id = p_booking AND status = 'held';
  PERFORM romoa_log(p_booking, 'held', 'refunded', p_actor, 'Declined: ' || v_bk.decline_reason || ' · full refund');
  RETURN v_bk;
END $$;

CREATE FUNCTION expire_unanswered_bookings() RETURNS int LANGUAGE plpgsql AS $$
DECLARE v_id uuid; v_n int := 0;
BEGIN
  FOR v_id IN SELECT id FROM bookings WHERE status = 'held' AND accepted_at IS NULL AND answer_by <= now() LOOP
    PERFORM decline_booking(v_id, NULL, NULL, 'No answer in time');
    v_n := v_n + 1;
  END LOOP;
  RETURN v_n;
END $$;

-- Guest never arrived: the cancellation rule decides the refund, as if they cancelled on arrival day.
CREATE FUNCTION no_show_booking(p_booking uuid, p_owner uuid, p_actor uuid)
RETURNS bookings LANGUAGE plpgsql AS $$
DECLARE v_bk bookings; v_policy cancel_policy; v_refund int; v_fee int;
BEGIN
  SELECT bk.* INTO v_bk FROM bookings bk JOIN businesses b ON b.id = bk.business_id
  WHERE bk.id = p_booking AND b.owner_id = p_owner FOR UPDATE OF bk;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'booking_not_found' USING HINT = 'Booking not found.';
  END IF;
  IF v_bk.status <> 'held' THEN
    RAISE EXCEPTION 'invalid_state' USING HINT = 'Only paid bookings that have not checked in can be marked as no-show.';
  END IF;
  IF current_date < v_bk.check_in THEN
    RAISE EXCEPTION 'too_early' USING HINT = 'You can mark a no-show from the arrival day.';
  END IF;
  SELECT cancellation INTO v_policy FROM businesses WHERE id = v_bk.business_id;
  v_refund := romoa_refund_for(v_policy, v_bk.check_in, v_bk.check_in, v_bk.total_cents);
  v_fee := romoa_fee(v_bk.total_cents - v_refund);
  UPDATE bookings SET status = 'cancelled', no_show = true, refund_cents = v_refund, fee_cents = v_fee,
    payout_cents = v_bk.total_cents - v_refund - v_fee
  WHERE id = p_booking RETURNING * INTO v_bk;
  UPDATE payments SET status = CASE WHEN v_refund = 0 THEN 'released'::payment_status ELSE 'partially_refunded'::payment_status END
  WHERE booking_id = p_booking AND status = 'held';
  PERFORM romoa_log(p_booking, 'held', 'cancelled', p_actor, 'Guest did not arrive');
  RETURN v_bk;
END $$;

-- check-in and complete now take the owner and the person doing it (owner or staff).
CREATE FUNCTION check_in_booking(p_booking uuid, p_owner uuid, p_actor uuid)
RETURNS bookings LANGUAGE plpgsql AS $$
DECLARE v_bk bookings;
BEGIN
  SELECT bk.* INTO v_bk FROM bookings bk JOIN businesses b ON b.id = bk.business_id
  WHERE bk.id = p_booking AND b.owner_id = p_owner FOR UPDATE OF bk;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'booking_not_found' USING HINT = 'Booking not found.';
  END IF;
  IF v_bk.status <> 'held' THEN
    RAISE EXCEPTION 'invalid_state' USING HINT = 'Only paid bookings can be checked in.';
  END IF;
  IF current_date < v_bk.check_in OR current_date >= v_bk.check_out THEN
    RAISE EXCEPTION 'too_early' USING HINT = 'Guests can only be checked in during their stay.';
  END IF;
  UPDATE bookings SET status = 'checked_in', accepted_at = COALESCE(accepted_at, now()), answer_by = NULL
  WHERE id = p_booking RETURNING * INTO v_bk;
  PERFORM romoa_log(p_booking, 'held', 'checked_in', p_actor, 'Guest checked in');
  RETURN v_bk;
END $$;

CREATE FUNCTION complete_booking(p_booking uuid, p_owner uuid, p_actor uuid)
RETURNS bookings LANGUAGE plpgsql AS $$
DECLARE v_bk bookings;
BEGIN
  SELECT bk.* INTO v_bk FROM bookings bk JOIN businesses b ON b.id = bk.business_id
  WHERE bk.id = p_booking AND b.owner_id = p_owner FOR UPDATE OF bk;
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

-- The two-argument forms stay for older callers: the owner acts for themselves.
CREATE OR REPLACE FUNCTION check_in_booking(p_booking uuid, p_actor uuid) RETURNS bookings
LANGUAGE sql AS $$ SELECT check_in_booking(p_booking, p_actor, p_actor) $$;
CREATE OR REPLACE FUNCTION complete_booking(p_booking uuid, p_actor uuid) RETURNS bookings
LANGUAGE sql AS $$ SELECT complete_booking(p_booking, p_actor, p_actor) $$;

-- ---------- messages between a guest and the business ----------
CREATE TABLE messages (
  id         bigserial PRIMARY KEY,
  booking_id uuid NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
  sender_id  uuid NOT NULL REFERENCES users(id),
  from_guest boolean NOT NULL,
  body       text NOT NULL CHECK (length(btrim(body)) BETWEEN 1 AND 2000),
  lang       text NOT NULL DEFAULT 'en' CHECK (lang ~ '^[a-z]{2}$'),
  read_at    timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX messages_booking ON messages (booking_id, id);

-- ---------- reviews: the business can answer ----------
ALTER TABLE reviews ADD COLUMN reply text NOT NULL DEFAULT '' CHECK (length(reply) <= 1000),
                    ADD COLUMN replied_at timestamptz;

-- ---------- team, reports, documents, payout details ----------
CREATE TABLE business_staff (
  owner_id   uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  staff_id   uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (owner_id, staff_id),
  CHECK (owner_id <> staff_id)
);
CREATE UNIQUE INDEX business_staff_one_owner ON business_staff (staff_id);

CREATE TABLE guest_reports (
  id          bigserial PRIMARY KEY,
  booking_id  uuid NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
  reporter_id uuid NOT NULL REFERENCES users(id),
  reason      text NOT NULL CHECK (length(btrim(reason)) BETWEEN 2 AND 80),
  created_at  timestamptz NOT NULL DEFAULT now(),
  UNIQUE (booking_id, reporter_id)
);

CREATE TABLE business_documents (
  id         bigserial PRIMARY KEY,
  owner_id   uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind       text NOT NULL CHECK (kind IN ('reg', 'id', 'tax')),
  path       text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (owner_id, kind)
);

ALTER TABLE users ADD COLUMN payout jsonb NOT NULL DEFAULT '{}';

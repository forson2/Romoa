-- 011: tools for the admin section.
--   * destinations made by admins: draft → coming soon → live, photos, more details, "tell me when it opens"
--   * disputes: guest and place disagree, Romoa holds the money until an admin decides
--   * help desk: questions from travellers and businesses, answered by admins
--   * travel alerts: tell people in a city what they need to know

-- ---------- destinations ----------
ALTER TABLE destinations
  ADD COLUMN status       text NOT NULL DEFAULT 'live' CHECK (status IN ('draft', 'soon', 'live')),
  ADD COLUMN opens_on     date,
  ADD COLUMN region       text NOT NULL DEFAULT '' CHECK (length(region) <= 80),
  ADD COLUMN good_for     text[] NOT NULL DEFAULT '{}'
    CHECK (good_for <@ ARRAY['families', 'couples', 'solo_women', 'friends', 'older', 'stepfree']::text[]),
  ADD COLUMN months       smallint[] NOT NULL DEFAULT '{}' CHECK (months <@ ARRAY[1,2,3,4,5,6,7,8,9,10,11,12]::smallint[]),
  ADD COLUMN safety       text NOT NULL DEFAULT 'normal' CHECK (safety IN ('normal', 'care', 'avoid')),
  ADD COLUMN created_at   timestamptz NOT NULL DEFAULT now(),
  ADD COLUMN updated_at   timestamptz NOT NULL DEFAULT now(),
  ADD COLUMN shown_at     timestamptz,          -- first time travellers could see it (coming soon or live)
  ADD COLUMN live_at      timestamptz,          -- when it opened for trips and bookings
  ADD COLUMN announced_at timestamptz;          -- when interested travellers were told about it

-- A draft can be saved before its place on the map is known.
ALTER TABLE destinations ALTER COLUMN lat DROP NOT NULL, ALTER COLUMN lng DROP NOT NULL;
ALTER TABLE destinations ADD CONSTRAINT destinations_pinned CHECK (status = 'draft' OR (lat IS NOT NULL AND lng IS NOT NULL));
UPDATE destinations SET shown_at = now(), live_at = now() WHERE status = 'live';

CREATE TABLE destination_photos (
  id             bigserial PRIMARY KEY,
  destination_id int  NOT NULL REFERENCES destinations(id) ON DELETE CASCADE,
  url            text NOT NULL CHECK (url ~ '^(https://|/media/)'),
  caption        text NOT NULL DEFAULT '' CHECK (length(caption) <= 120),
  credit         text NOT NULL DEFAULT '' CHECK (length(credit) <= 60),
  position       int  NOT NULL DEFAULT 0
);
CREATE INDEX destination_photos_dest ON destination_photos (destination_id, position);

-- "Tell me when it opens".
CREATE TABLE destination_follows (
  destination_id int  NOT NULL REFERENCES destinations(id) ON DELETE CASCADE,
  user_id        uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at     timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (destination_id, user_id)
);

-- Trips can only be planned in destinations that are open.
CREATE FUNCTION romoa_trip_destination_open() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF (SELECT status FROM destinations WHERE id = NEW.destination_id) <> 'live' THEN
    RAISE EXCEPTION 'destination_not_open' USING HINT = 'This destination is not open for trips yet.';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER trips_destination_open BEFORE INSERT OR UPDATE OF destination_id ON trips
  FOR EACH ROW EXECUTE FUNCTION romoa_trip_destination_open();

-- ---------- disputes ----------
CREATE TABLE disputes (
  id                bigserial PRIMARY KEY,
  booking_id        uuid NOT NULL UNIQUE REFERENCES bookings(id) ON DELETE CASCADE,
  opened_by         uuid NOT NULL REFERENCES users(id),
  reason            text NOT NULL CHECK (reason IN ('not_as_shown', 'dirty', 'unsafe', 'closed', 'charged_more', 'other')),
  ask               text NOT NULL CHECK (ask IN ('full', 'part')),
  ask_cents         int CHECK (ask_cents IS NULL OR ask_cents > 0),
  guest_text        text NOT NULL CHECK (length(btrim(guest_text)) BETWEEN 10 AND 1000),
  guest_photos      text[] NOT NULL DEFAULT '{}' CHECK (cardinality(guest_photos) <= 4),
  place_text        text NOT NULL DEFAULT '' CHECK (length(place_text) <= 1000),
  place_offer_cents int CHECK (place_offer_cents IS NULL OR place_offer_cents >= 0),
  place_photos      text[] NOT NULL DEFAULT '{}' CHECK (cardinality(place_photos) <= 4),
  status            text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'answered', 'decided', 'withdrawn')),
  outcome           text CHECK (outcome IN ('guest', 'split', 'place', 'custom')),
  refund_cents      int NOT NULL DEFAULT 0 CHECK (refund_cents >= 0),
  payer             text CHECK (payer IN ('place', 'romoa')),
  decision_note     text NOT NULL DEFAULT '' CHECK (length(decision_note) <= 600),
  decided_by        uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at        timestamptz NOT NULL DEFAULT now(),
  answered_at       timestamptz,
  decided_at        timestamptz
);
CREATE INDEX disputes_open ON disputes (created_at DESC) WHERE status IN ('open', 'answered');

-- The decision moves money: the guest gets p_refund back. Either the place pays it (its payout drops, the fee is
-- worked out again on what is kept) or Romoa pays it out of its own fee.
CREATE FUNCTION decide_dispute(p_dispute bigint, p_admin uuid, p_outcome text, p_refund int, p_payer text, p_note text)
RETURNS disputes LANGUAGE plpgsql AS $$
DECLARE v_d disputes; v_bk bookings; v_left int; v_fee int; v_from booking_status;
BEGIN
  PERFORM romoa_require_admin(p_admin);
  SELECT * INTO v_d FROM disputes WHERE id = p_dispute FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'dispute_not_found' USING HINT = 'Dispute not found.';
  END IF;
  IF v_d.status NOT IN ('open', 'answered') THEN
    RAISE EXCEPTION 'invalid_state' USING HINT = 'This dispute is already closed.';
  END IF;
  SELECT * INTO v_bk FROM bookings WHERE id = v_d.booking_id FOR UPDATE;
  IF v_bk.status NOT IN ('held', 'checked_in', 'completed') THEN
    RAISE EXCEPTION 'invalid_state' USING HINT = 'This booking can no longer be refunded.';
  END IF;
  v_left := v_bk.total_cents - v_bk.refund_cents;
  IF p_refund < 0 OR p_refund > v_left THEN
    RAISE EXCEPTION 'bad_amount' USING HINT = 'The refund must be between 0 and what the guest paid.';
  END IF;
  IF p_refund > 0 AND p_payer = 'romoa' AND p_refund > v_bk.fee_cents THEN
    RAISE EXCEPTION 'bad_amount' USING HINT = 'Romoa can only pay back up to its own fee. Let the place pay the rest.';
  END IF;
  v_from := v_bk.status;
  IF p_refund > 0 THEN
    IF p_payer = 'romoa' THEN
      UPDATE bookings SET refund_cents = refund_cents + p_refund, fee_cents = fee_cents - p_refund WHERE id = v_bk.id;
    ELSIF p_refund = v_left THEN
      UPDATE bookings SET refund_cents = total_cents, fee_cents = 0, payout_cents = 0,
        status = CASE WHEN status = 'completed' THEN status ELSE 'refunded' END WHERE id = v_bk.id;
    ELSE
      v_fee := romoa_fee(v_left - p_refund);
      UPDATE bookings SET refund_cents = refund_cents + p_refund, fee_cents = v_fee,
        payout_cents = total_cents - refund_cents - p_refund - v_fee WHERE id = v_bk.id;
    END IF;
    UPDATE payments SET status = CASE WHEN p_refund = v_left THEN 'refunded' ELSE 'partially_refunded' END::payment_status
    WHERE booking_id = v_bk.id AND status IN ('held', 'partially_refunded');
  END IF;
  SELECT * INTO v_bk FROM bookings WHERE id = v_d.booking_id;
  PERFORM romoa_log(v_bk.id, v_from, v_bk.status, p_admin,
    CASE WHEN p_refund > 0 THEN 'Dispute decided · ' || (p_refund / 100.0)::numeric(12, 2) || ' back to the guest'
         ELSE 'Dispute decided · no refund' END);
  UPDATE disputes SET status = 'decided', outcome = p_outcome, refund_cents = p_refund, payer = CASE WHEN p_refund > 0 THEN p_payer END,
    decision_note = btrim(COALESCE(p_note, '')), decided_by = p_admin, decided_at = now()
  WHERE id = p_dispute RETURNING * INTO v_d;
  RETURN v_d;
END $$;

-- ---------- help desk ----------
CREATE TABLE help_tickets (
  id             bigserial PRIMARY KEY,
  user_id        uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind           text NOT NULL CHECK (kind IN ('booking', 'payment', 'account', 'listing', 'other')),
  subject        text NOT NULL CHECK (length(btrim(subject)) BETWEEN 3 AND 120),
  booking_ref    text NOT NULL DEFAULT '' CHECK (length(booking_ref) <= 20),
  status         text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'solved')),
  assigned_to    uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at     timestamptz NOT NULL DEFAULT now(),
  last_at        timestamptz NOT NULL DEFAULT now(),
  first_reply_at timestamptz,
  solved_at      timestamptz
);
CREATE INDEX help_tickets_open ON help_tickets (last_at DESC) WHERE status = 'open';
CREATE INDEX help_tickets_user ON help_tickets (user_id, last_at DESC);

CREATE TABLE help_messages (
  id         bigserial PRIMARY KEY,
  ticket_id  bigint NOT NULL REFERENCES help_tickets(id) ON DELETE CASCADE,
  sender_id  uuid REFERENCES users(id) ON DELETE SET NULL,
  from_staff boolean NOT NULL,
  body       text NOT NULL CHECK (length(btrim(body)) BETWEEN 1 AND 2000),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX help_messages_ticket ON help_messages (ticket_id, id);

-- ---------- travel alerts ----------
CREATE TABLE travel_alerts (
  id             bigserial PRIMARY KEY,
  destination_id int  NOT NULL REFERENCES destinations(id) ON DELETE CASCADE,
  kind           text NOT NULL CHECK (kind IN ('safety', 'weather', 'info')),
  body           text NOT NULL CHECK (length(btrim(body)) BETWEEN 10 AND 180),
  to_now         boolean NOT NULL DEFAULT true,
  to_soon        boolean NOT NULL DEFAULT true,
  to_biz         boolean NOT NULL DEFAULT false,
  reach          int  NOT NULL DEFAULT 0,
  sent_by        uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at     timestamptz NOT NULL DEFAULT now(),
  CHECK (to_now OR to_soon OR to_biz)
);
CREATE INDEX travel_alerts_dest ON travel_alerts (destination_id, created_at DESC);
-- Who each alert went to, worked out when it was sent.
CREATE TABLE travel_alert_people (
  alert_id bigint NOT NULL REFERENCES travel_alerts(id) ON DELETE CASCADE,
  user_id  uuid   NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  PRIMARY KEY (alert_id, user_id)
);
CREATE INDEX travel_alert_people_user ON travel_alert_people (user_id);

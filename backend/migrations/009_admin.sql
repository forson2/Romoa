-- 009: the admin section. Admins sign in with their own password plus an emailed code,
-- every admin action is logged, reports get an outcome, partial refunds, payouts marked as sent.

-- ---------- admin accounts ----------
ALTER TABLE users
  ADD COLUMN admin_level  text CHECK (admin_level IN ('owner', 'support')),
  ADD COLUMN suspended_at timestamptz,
  ADD COLUMN warned_at    timestamptz,
  ADD COLUMN warning      text NOT NULL DEFAULT '' CHECK (length(warning) <= 300),
  ADD COLUMN last_seen_at timestamptz;

-- Admins always have a level (support unless made owner); nobody else has one.
CREATE FUNCTION romoa_admin_level() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.role = 'admin' THEN
    NEW.admin_level := COALESCE(NEW.admin_level, 'support');
  ELSE
    NEW.admin_level := NULL;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER users_admin_level BEFORE INSERT OR UPDATE OF role, admin_level ON users
  FOR EACH ROW EXECUTE FUNCTION romoa_admin_level();

-- One code at a time per admin. Too many wrong codes lock the admin sign-in for a while.
CREATE TABLE admin_codes (
  user_id      uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  code_hash    text,
  expires_at   timestamptz,
  attempts     int NOT NULL DEFAULT 0,
  sent_at      timestamptz,
  locked_until timestamptz
);

CREATE TABLE admin_log (
  id       bigserial PRIMARY KEY,
  admin_id uuid REFERENCES users(id) ON DELETE SET NULL,
  action   text NOT NULL CHECK (length(action) BETWEEN 1 AND 300),
  at       timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX admin_log_at ON admin_log (at DESC);

-- ---------- reviewing businesses ----------
ALTER TABLE businesses ADD COLUMN review_note text NOT NULL DEFAULT '' CHECK (length(review_note) <= 300);

-- Send a waiting listing back to its owner with what to fix.
CREATE FUNCTION ask_listing_changes(p_business uuid, p_admin uuid, p_note text)
RETURNS businesses LANGUAGE plpgsql AS $$
DECLARE v_b businesses;
BEGIN
  PERFORM romoa_require_admin(p_admin);
  UPDATE businesses SET status = 'draft', review_note = btrim(p_note), submitted_at = NULL
  WHERE id = p_business AND status = 'pending_review'
  RETURNING * INTO v_b;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'invalid_state' USING HINT = 'Only listings waiting for review can be sent back.';
  END IF;
  RETURN v_b;
END $$;

-- A fresh submit clears the old note.
CREATE FUNCTION romoa_clear_review_note() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.status IN ('pending_review', 'verified') AND OLD.status IS DISTINCT FROM NEW.status THEN
    NEW.review_note := '';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER businesses_review_note BEFORE UPDATE OF status ON businesses
  FOR EACH ROW EXECUTE FUNCTION romoa_clear_review_note();

-- ---------- reports ----------
ALTER TABLE guest_reports
  ADD COLUMN outcome     text CHECK (outcome IN ('dismiss', 'warn', 'suspend')),
  ADD COLUMN resolved_at timestamptz,
  ADD COLUMN resolved_by uuid REFERENCES users(id) ON DELETE SET NULL;
CREATE INDEX guest_reports_open ON guest_reports (created_at DESC) WHERE outcome IS NULL;

-- ---------- refunds of part of a booking ----------
-- Gives back p_amount more to the guest. A refund of everything that is left ends the booking as refunded;
-- otherwise the booking carries on and the fee and payout are worked out again on what is kept.
CREATE FUNCTION admin_refund_part(p_booking uuid, p_admin uuid, p_amount int, p_note text)
RETURNS bookings LANGUAGE plpgsql AS $$
DECLARE v_bk bookings; v_refund int; v_fee int;
BEGIN
  PERFORM romoa_require_admin(p_admin);
  SELECT * INTO v_bk FROM bookings WHERE id = p_booking FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'booking_not_found' USING HINT = 'Booking not found.';
  END IF;
  IF v_bk.status NOT IN ('held', 'checked_in') THEN
    RAISE EXCEPTION 'invalid_state' USING HINT = 'Only paid, unfinished bookings can be refunded.';
  END IF;
  IF p_amount IS NULL OR p_amount <= 0 OR v_bk.refund_cents + p_amount > v_bk.total_cents THEN
    RAISE EXCEPTION 'bad_amount' USING HINT = 'The refund must be more than 0 and no more than what is left.';
  END IF;
  IF v_bk.refund_cents + p_amount = v_bk.total_cents THEN
    RETURN admin_refund_booking(p_booking, p_admin, p_note);
  END IF;
  v_refund := v_bk.refund_cents + p_amount;
  v_fee := romoa_fee(v_bk.total_cents - v_refund);
  UPDATE bookings SET refund_cents = v_refund, fee_cents = v_fee, payout_cents = v_bk.total_cents - v_refund - v_fee
  WHERE id = p_booking RETURNING * INTO v_bk;
  UPDATE payments SET status = 'partially_refunded' WHERE booking_id = p_booking AND status = 'held';
  PERFORM romoa_log(p_booking, v_bk.status, v_bk.status, p_admin, COALESCE(NULLIF(btrim(p_note), ''), 'Part refunded by Romoa'));
  RETURN v_bk;
END $$;

-- ---------- payouts ----------
CREATE TABLE payouts_sent (
  owner_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  payday   date NOT NULL,
  cents    int NOT NULL CHECK (cents >= 0),
  sent_at  timestamptz NOT NULL DEFAULT now(),
  sent_by  uuid REFERENCES users(id) ON DELETE SET NULL,
  PRIMARY KEY (owner_id, payday)
);

-- Admins made before this migration are owners.
UPDATE users SET admin_level = 'owner' WHERE role = 'admin';

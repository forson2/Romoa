-- Tests for the money and listing rules that live in the database.
-- Run against a database with migrations applied. Everything is rolled back.
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f tests/sql/test_rules.sql
\set ON_ERROR_STOP 1
\set QUIET 1
BEGIN;

CREATE FUNCTION pg_temp.expect_error(p_sql text, p_code text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  BEGIN
    EXECUTE p_sql;
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM <> p_code THEN
      RAISE EXCEPTION 'expected error %, got %', p_code, SQLERRM;
    END IF;
    RETURN;
  END;
  RAISE EXCEPTION 'expected error % but it succeeded: %', p_code, p_sql;
END $$;

CREATE FUNCTION pg_temp.eq(p_got text, p_want text, p_what text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF p_got IS DISTINCT FROM p_want THEN
    RAISE EXCEPTION '%: expected %, got %', p_what, p_want, p_got;
  END IF;
END $$;

-- ---------- fixtures ----------
-- a = admin, b = business owner, c / d = travellers
INSERT INTO users (id, email, full_name, password_hash, role) VALUES
  ('00000000-0000-0000-0000-00000000000a', 'admin@test.io',  'Admin',  'x', 'admin'),
  ('00000000-0000-0000-0000-00000000000b', 'owner@test.io',  'Owner',  'x', 'business'),
  ('00000000-0000-0000-0000-00000000000c', 'guest@test.io',  'Guest',  'x', 'traveller'),
  ('00000000-0000-0000-0000-00000000000d', 'guest2@test.io', 'Guest2', 'x', 'traveller');
INSERT INTO destinations (id, slug, name, country, city, lat, lng) VALUES
  (901, 'kyoto-test', 'Japan', 'Japan', 'Kyoto', 35.0116, 135.7681);
INSERT INTO businesses (id, owner_id, kind, name) VALUES
  ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-00000000000b', 'hotel', 'Kaede House');
-- one family room (1 unit), one double (2 units)
INSERT INTO rooms (id, business_id, name, sleeps, units, price_cents) VALUES
  ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000b1', 'Family room', 4, 1, 18500),
  ('00000000-0000-0000-0000-0000000000c2', '00000000-0000-0000-0000-0000000000b1', 'Double', 2, 2, 14000);
INSERT INTO extras (id, business_id, name, price_cents) VALUES
  ('00000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-0000000000b1', 'Spa', 6000),
  ('00000000-0000-0000-0000-0000000000e2', '00000000-0000-0000-0000-0000000000b1', 'Pickup', 4500);

DO $$
DECLARE
  A  uuid := '00000000-0000-0000-0000-00000000000a';
  OW uuid := '00000000-0000-0000-0000-00000000000b';
  G  uuid := '00000000-0000-0000-0000-00000000000c';
  G2 uuid := '00000000-0000-0000-0000-00000000000d';
  BZ uuid := '00000000-0000-0000-0000-0000000000b1';
  FAM uuid := '00000000-0000-0000-0000-0000000000c1';
  DBL uuid := '00000000-0000-0000-0000-0000000000c2';
  SPA uuid := '00000000-0000-0000-0000-0000000000e1';
  PICK uuid := '00000000-0000-0000-0000-0000000000e2';
  d0 date := current_date;
  bk bookings;
  bk2 bookings;
  biz businesses;
  n int;
BEGIN
  -- ===== fit score =====
  PERFORM pg_temp.eq(romoa_fit_score('{}', '{kids}')::text, NULL, 'fit with no needs');
  PERFORM pg_temp.eq(romoa_fit_score('{kids,halal}', '{kids,halal,quiet}')::text, '100', 'fit all met');
  PERFORM pg_temp.eq(romoa_fit_score('{kids,halal}', '{kids}')::text, '78', 'fit half met');  -- 55 + 22.5 -> 78 (round half up)
  PERFORM pg_temp.eq(romoa_fit_score('{kids,halal,vegan}', '{}')::text, '55', 'fit none met');
  PERFORM pg_temp.eq(romoa_fit_score('{kids,kids}', '{kids}')::text, '100', 'fit ignores duplicates');

  -- ===== needs validation =====
  BEGIN
    UPDATE users SET needs = '{flying}' WHERE id = G;
    RAISE EXCEPTION 'unknown need was accepted';
  EXCEPTION WHEN check_violation THEN NULL;
  END;

  -- ===== listing lifecycle =====
  PERFORM pg_temp.expect_error(format('SELECT submit_listing(%L, %L)', BZ, G), 'listing_not_found');       -- not the owner
  PERFORM pg_temp.expect_error(format('SELECT submit_listing(%L, %L)', BZ, OW), 'listing_incomplete');     -- no location yet
  UPDATE businesses SET destination_id = 901, lat = 35.0, lng = 135.78, about = 'Quiet garden rooms near the temples.' WHERE id = BZ;
  PERFORM pg_temp.expect_error(format('SELECT submit_listing(%L, %L)', BZ, OW), 'listing_incomplete');     -- no photo yet
  INSERT INTO business_photos (business_id, url) VALUES (BZ, 'https://example.com/a.jpg');
  -- cannot book a listing that is not verified
  PERFORM pg_temp.expect_error(format('SELECT create_booking(%L, %L, %L, %L, 2)', G, FAM, d0 + 10, d0 + 13), 'listing_not_bookable');
  biz := submit_listing(BZ, OW);
  PERFORM pg_temp.eq(biz.status::text, 'pending_review', 'submitted status');
  PERFORM pg_temp.expect_error(format('SELECT verify_listing(%L, %L, true)', BZ, OW), 'forbidden');        -- owners cannot verify
  UPDATE businesses SET needs_supported = '{kids,halal,stepfree}' WHERE id = BZ;
  biz := verify_listing(BZ, A, true);
  PERFORM pg_temp.eq(biz.status::text, 'verified', 'verified status');
  PERFORM pg_temp.eq(biz.needs_verified::text, 'true', 'needs checked in person');
  UPDATE businesses SET needs_supported = '{kids,halal}' WHERE id = BZ;
  PERFORM pg_temp.eq((SELECT needs_verified FROM businesses WHERE id = BZ)::text, 'false', 'editing needs clears the in-person check');

  -- ===== booking validation =====
  PERFORM pg_temp.expect_error(format('SELECT create_booking(%L, %L, %L, %L, 2)', G, FAM, d0 + 5, d0 + 5), 'invalid_dates');
  PERFORM pg_temp.expect_error(format('SELECT create_booking(%L, %L, %L, %L, 2)', G, FAM, d0 - 1, d0 + 2), 'invalid_dates');
  PERFORM pg_temp.expect_error(format('SELECT create_booking(%L, %L, %L, %L, 2)', G, FAM, d0 + 1, d0 + 70), 'invalid_dates');
  PERFORM pg_temp.expect_error(format('SELECT create_booking(%L, %L, %L, %L, 5)', G, FAM, d0 + 10, d0 + 13), 'too_many_guests');
  PERFORM pg_temp.expect_error(format('SELECT create_booking(%L, %L, %L, %L, 2)', OW, FAM, d0 + 10, d0 + 13), 'cannot_book_own_listing');
  PERFORM pg_temp.expect_error(format('SELECT create_booking(%L, %L, %L, %L, 2)', G, gen_random_uuid(), d0 + 10, d0 + 13), 'room_not_found');
  PERFORM pg_temp.expect_error(format('SELECT create_booking(%L, %L, %L, %L, 2, ARRAY[%L]::uuid[])', G, FAM, d0 + 10, d0 + 13, gen_random_uuid()), 'invalid_extras');

  -- ===== price: 3 nights x 185 + spa 60 + pickup 45 = 660.00, fee 10% =====
  bk := create_booking(G, FAM, d0 + 10, d0 + 13, 2, ARRAY[SPA, PICK, SPA]);   -- duplicate extra counted once
  PERFORM pg_temp.eq(bk.status::text, 'pending_payment', 'new booking status');
  PERFORM pg_temp.eq(bk.nights::text, '3', 'nights');
  PERFORM pg_temp.eq(bk.extras_cents::text, '10500', 'extras total');
  PERFORM pg_temp.eq(bk.total_cents::text, '66000', 'booking total');
  PERFORM pg_temp.eq(bk.fee_cents::text, '6600', 'platform fee');
  PERFORM pg_temp.eq(bk.payout_cents::text, '59400', 'business payout');
  PERFORM pg_temp.eq((bk.ref ~ '^RM-[0-9A-F]{7}$')::text, 'true', 'booking reference format');
  PERFORM pg_temp.eq((SELECT count(*) FROM booking_extras WHERE booking_id = bk.id)::text, '2', 'extras saved');

  -- ===== availability: the family room has one unit =====
  PERFORM pg_temp.eq(rooms_free(FAM, d0 + 10, d0 + 13)::text, '0', 'pending booking holds the room');
  PERFORM pg_temp.expect_error(format('SELECT create_booking(%L, %L, %L, %L, 2)', G2, FAM, d0 + 12, d0 + 14), 'room_unavailable');  -- overlaps
  bk2 := create_booking(G2, FAM, d0 + 13, d0 + 15, 2);                                                         -- starts on check-out day: fine
  PERFORM pg_temp.eq(bk2.status::text, 'pending_payment', 'back-to-back booking allowed');
  -- an unpaid hold that ran out frees the room
  UPDATE bookings SET expires_at = now() - interval '1 minute' WHERE id = bk2.id;
  PERFORM pg_temp.eq(rooms_free(FAM, d0 + 13, d0 + 15)::text, '1', 'expired hold frees the room');
  n := expire_pending_bookings();
  PERFORM pg_temp.eq(n::text, '1', 'one booking expired');
  PERFORM pg_temp.eq((SELECT status FROM bookings WHERE id = bk2.id)::text, 'expired', 'expired status');
  -- the double room has two units
  PERFORM create_booking(G2, DBL, d0 + 10, d0 + 12, 2);
  PERFORM create_booking(G2, DBL, d0 + 10, d0 + 12, 2);
  PERFORM pg_temp.expect_error(format('SELECT create_booking(%L, %L, %L, %L, 1)', G2, DBL, d0 + 11, d0 + 12), 'room_unavailable');

  -- ===== payment =====
  PERFORM pg_temp.expect_error(format('SELECT pay_booking_test(%L, %L)', bk.id, G2), 'booking_not_found');   -- someone else's booking
  PERFORM pg_temp.expect_error(format('SELECT confirm_payment(%L, %L, %L, %s)', bk.id, 'mpesa', 'MP1', 100), 'amount_mismatch');
  bk := confirm_payment(bk.id, 'mpesa', 'MP1', 66000);
  PERFORM pg_temp.eq(bk.status::text, 'held', 'paid booking is held');
  PERFORM pg_temp.eq((bk.expires_at IS NULL)::text, 'true', 'paid booking does not expire');
  bk := confirm_payment(bk.id, 'mpesa', 'MP1', 66000);                                                       -- same webhook twice
  PERFORM pg_temp.eq((SELECT count(*) FROM payments WHERE booking_id = bk.id)::text, '1', 'duplicate confirmation ignored');
  PERFORM pg_temp.expect_error(format('SELECT confirm_payment(%L, %L, %L, %s)', bk.id, 'mpesa', 'MP2', 66000), 'invalid_state');

  -- ===== check-in and completion =====
  PERFORM pg_temp.expect_error(format('SELECT check_in_booking(%L, %L)', bk.id, G), 'booking_not_found');    -- travellers cannot
  PERFORM pg_temp.expect_error(format('SELECT check_in_booking(%L, %L)', bk.id, OW), 'too_early');
  UPDATE bookings SET check_in = d0 - 3, check_out = d0 WHERE id = bk.id;                                    -- move the stay into the past
  PERFORM pg_temp.expect_error(format('SELECT check_in_booking(%L, %L)', bk.id, OW), 'too_early');           -- stay is over
  UPDATE bookings SET check_in = d0 - 2, check_out = d0 + 1 WHERE id = bk.id;
  bk := check_in_booking(bk.id, OW);
  PERFORM pg_temp.eq(bk.status::text, 'checked_in', 'checked in');
  PERFORM pg_temp.expect_error(format('SELECT cancel_booking(%L, %L)', bk.id, G), 'invalid_state');         -- too late to cancel
  PERFORM pg_temp.expect_error(format('SELECT complete_booking(%L, %L)', bk.id, OW), 'too_early');
  UPDATE bookings SET check_in = d0 - 3, check_out = d0 WHERE id = bk.id;
  bk := complete_booking(bk.id, OW);
  PERFORM pg_temp.eq(bk.status::text, 'completed', 'completed');
  PERFORM pg_temp.eq((SELECT status FROM payments WHERE booking_id = bk.id)::text, 'released', 'payout released');
  PERFORM pg_temp.eq((SELECT string_agg(to_status::text, ',' ORDER BY id) FROM booking_events WHERE booking_id = bk.id),
                     'pending_payment,held,checked_in,completed', 'audit trail');

  -- ===== cancellation and refunds (free_3_days) =====
  bk := create_booking(G, FAM, d0 + 20, d0 + 22, 2);
  bk := cancel_booking(bk.id, G);                                                                            -- unpaid
  PERFORM pg_temp.eq(bk.status || '/' || bk.refund_cents || '/' || bk.payout_cents, 'cancelled/0/0', 'unpaid cancel');

  bk := create_booking(G, FAM, d0 + 20, d0 + 22, 2);
  bk := pay_booking_test(bk.id, G);
  PERFORM pg_temp.expect_error(format('SELECT cancel_booking(%L, %L)', bk.id, G2), 'booking_not_found');
  bk := cancel_booking(bk.id, G);                                                                            -- 20 days ahead: full refund
  PERFORM pg_temp.eq(bk.refund_cents || '/' || bk.fee_cents || '/' || bk.payout_cents, '37000/0/0', 'early cancel full refund');
  PERFORM pg_temp.eq((SELECT status FROM payments WHERE booking_id = bk.id)::text, 'refunded', 'payment refunded');

  bk := create_booking(G, FAM, d0 + 2, d0 + 4, 2);
  bk := pay_booking_test(bk.id, G);
  bk := cancel_booking(bk.id, G);                                                                            -- 2 days ahead: no refund
  PERFORM pg_temp.eq(bk.refund_cents || '/' || bk.fee_cents || '/' || bk.payout_cents, '0/3700/33300', 'late cancel keeps payout');
  PERFORM pg_temp.eq((SELECT status FROM payments WHERE booking_id = bk.id)::text, 'released', 'payment released to business');
  PERFORM pg_temp.eq(romoa_refund_for('free_7_days', d0 + 7, d0, 100)::text, '100', '7-day policy on day 7');
  PERFORM pg_temp.eq(romoa_refund_for('free_7_days', d0 + 6, d0, 100)::text, '0', '7-day policy on day 6');
  PERFORM pg_temp.eq(romoa_refund_for('non_refundable', d0 + 90, d0, 100)::text, '0', 'non-refundable');

  -- ===== admin refund =====
  bk := create_booking(G, FAM, d0 + 30, d0 + 31, 1);
  bk := pay_booking_test(bk.id, G);
  PERFORM pg_temp.expect_error(format('SELECT admin_refund_booking(%L, %L, %L)', bk.id, OW, 'x'), 'forbidden');
  bk := admin_refund_booking(bk.id, A, 'Hotel overbooked');
  PERFORM pg_temp.eq(bk.status || '/' || bk.refund_cents || '/' || bk.payout_cents, 'refunded/18500/0', 'admin refund');

  -- ===== fee setting =====
  UPDATE settings SET value = '1250' WHERE key = 'platform_fee_bps';
  PERFORM pg_temp.eq(romoa_fee(10000)::text, '1250', 'fee follows the admin setting');
  UPDATE settings SET value = '1000' WHERE key = 'platform_fee_bps';

  -- ===== late payment after the hold ran out =====
  bk := create_booking(G, DBL, d0 + 40, d0 + 41, 1);
  UPDATE bookings SET expires_at = now() - interval '1 minute' WHERE id = bk.id;
  bk := confirm_payment(bk.id, 'card', 'CARD1', bk.total_cents);                                             -- room still free: accepted
  PERFORM pg_temp.eq(bk.status::text, 'held', 'late payment accepted while room is free');
  bk := create_booking(G, FAM, d0 + 40, d0 + 41, 1);
  UPDATE bookings SET expires_at = now() - interval '1 minute' WHERE id = bk.id;
  bk2 := create_booking(G2, FAM, d0 + 40, d0 + 41, 1);                                                       -- someone else takes it
  PERFORM pg_temp.expect_error(format('SELECT confirm_payment(%L, %L, %L, %s)', bk.id, 'card', 'CARD2', bk.total_cents), 'booking_expired');

  -- ===== search =====
  PERFORM pg_temp.eq((SELECT count(*) FROM search_stays('kyoto-test', '{kids,halal}'))::text, '1', 'search by destination');
  PERFORM pg_temp.eq((SELECT fit FROM search_stays('kyoto-test', '{kids,halal}'))::text, '100', 'search fit score');
  PERFORM pg_temp.eq((SELECT from_price_cents FROM search_stays('kyoto-test', '{}'))::text, '14000', 'from price is the cheapest room');
  PERFORM pg_temp.eq((SELECT count(*) FROM search_stays(NULL, '{}', 35.01, 135.77, 5))::text, '1', 'nearby within 5 km');
  PERFORM pg_temp.eq((SELECT count(*) FROM search_stays(NULL, '{}', -1.29, 36.82, 50))::text, '0', 'nothing near Nairobi');
  PERFORM pg_temp.eq(((SELECT distance_km FROM search_stays(NULL, '{}', 35.01, 135.77, 5)) BETWEEN 1 AND 3)::text, 'true', 'distance in km');
  PERFORM suspend_listing(BZ, A);
  PERFORM pg_temp.eq((SELECT count(*) FROM search_stays('kyoto-test', '{}'))::text, '0', 'suspended listings are hidden');
  PERFORM pg_temp.expect_error(format('SELECT create_booking(%L, %L, %L, %L, 1)', G, DBL, d0 + 50, d0 + 51), 'listing_not_bookable');

  RAISE NOTICE 'ALL SQL TESTS PASSED';
END $$;

ROLLBACK;

-- 018: admin totals add bookings in different currencies together, so each is turned into US dollars first.
-- fx_rates: US dollars for one unit of each currency. Update a rate with:
--   UPDATE fx_rates SET usd_per = 1 / 130.41, as_of = current_date WHERE currency = 'KES';
CREATE TABLE IF NOT EXISTS fx_rates (
  currency text PRIMARY KEY CHECK (currency ~ '^[A-Z]{3}$'),
  usd_per  double precision NOT NULL CHECK (usd_per > 0),
  as_of    date NOT NULL DEFAULT current_date
);
INSERT INTO fx_rates (currency, usd_per, as_of)
SELECT c, 1 / u, DATE '2026-12-18' FROM (VALUES
  ('USD', 1), ('EUR', 0.9319), ('GBP', 0.7818), ('KES', 130.41), ('TZS', 2767.31), ('UGX', 3670), ('RWF', 1478.79),
  ('ZAR', 17.67), ('MAD', 10.31), ('EGP', 54.15), ('GEL', 2.585), ('ALL', 83.66), ('TRY', 51.41), ('ISK', 127.13),
  ('JPY', 161.48), ('THB', 34.06), ('VND', 26119.89), ('IDR', 18434.45), ('AED', 3.6725), ('BRL', 5.665), ('ARS', 1619.51),
  ('MXN', 19.93), ('PEN', 3.473), ('CAD', 1.444)
) AS r(c, u)
ON CONFLICT (currency) DO NOTHING;

-- Cents in a currency → US cents. A currency with no rate falls back to a destination's own rate, then counts as dollars.
CREATE OR REPLACE FUNCTION romoa_usd_cents(cents bigint, cur text) RETURNS bigint LANGUAGE sql STABLE AS $$
  SELECT round(cents * COALESCE(
    (SELECT usd_per FROM fx_rates WHERE currency = cur),
    (SELECT (local_info->>'usd_rate')::float8 FROM destinations
      WHERE local_info->>'currency' = cur AND (local_info->>'usd_rate')::float8 > 0 LIMIT 1),
    1))::bigint
$$;

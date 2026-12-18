-- 020: "When to go" and "A day here costs" on destination pages.
--   avoid_months: months to skip (rains, heat, closed season). `months` already holds the great months.
--   day_cost: a day's spending per person, not counting the stay, in the destination's own money:
--             {"budget": 40, "mid": 80, "comfort": 160}
ALTER TABLE destinations
  ADD COLUMN IF NOT EXISTS avoid_months smallint[] NOT NULL DEFAULT '{}'
    CHECK (avoid_months <@ ARRAY[1,2,3,4,5,6,7,8,9,10,11,12]::smallint[]),
  ADD COLUMN IF NOT EXISTS day_cost jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(day_cost) = 'object');

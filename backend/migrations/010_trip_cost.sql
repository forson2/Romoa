-- 010: what a trip will roughly cost, as you plan it.
-- Romoa fills in estimates (meals, a typical stay); you can change any amount, and add other costs yourself.

-- true while the amount is Romoa's guess; false once you type your own.
ALTER TABLE plan_items ADD COLUMN cost_estimated boolean NOT NULL DEFAULT false;
ALTER TABLE plan_items ADD CONSTRAINT plan_items_cost_max CHECK (cost_cents <= 100000000);

-- Flights, transport, shopping: anything outside the day plans.
ALTER TABLE trips ADD COLUMN other_cents int NOT NULL DEFAULT 0 CHECK (other_cents BETWEEN 0 AND 100000000);

-- Service prices Romoa put in the plan are "from" prices, so they count as estimates too.
UPDATE plan_items SET cost_estimated = true WHERE suggested AND cost_cents > 0;

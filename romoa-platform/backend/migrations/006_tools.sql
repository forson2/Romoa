-- Romoa: local tips, fair-price reports, in-app notifications and "plan the whole trip".

-- ---------- local know-how ----------
-- {"prices": [{"icon", "title", "rows": [{"item", "note", "low", "high"}]}],
--  "essentials": [{"icon", "title", "body"}], "customs": [{"tag", "title", "body"}], "hours": [{"what", "when"}],
--  "currency": "KES", "usd_rate": 0.0077}
ALTER TABLE destinations ADD COLUMN local_info jsonb NOT NULL DEFAULT '{}';

CREATE TABLE price_reports (
  id             bigserial PRIMARY KEY,
  destination_id int  NOT NULL REFERENCES destinations(id) ON DELETE CASCADE,
  user_id        uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  item           text NOT NULL CHECK (length(btrim(item)) BETWEEN 2 AND 80),
  amount         numeric(12, 2) NOT NULL CHECK (amount > 0 AND amount < 100000000),
  currency       char(3) NOT NULL CHECK (currency ~ '^[A-Z]{3}$'),
  note           text NOT NULL DEFAULT '' CHECK (length(note) <= 200),
  created_at     timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX price_reports_dest ON price_reports (destination_id, created_at DESC);

-- ---------- notifications ----------
-- Notifications are worked out from your trips and bookings when you open them; this only remembers what you've read.
CREATE TABLE notification_reads (
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  key     text NOT NULL CHECK (length(key) <= 120),
  read_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, key)
);

ALTER TABLE users ADD COLUMN notify_prefs jsonb NOT NULL DEFAULT '{"trip": true, "pay": true, "weather": true, "social": true}';

-- ---------- plans Romoa made for you ----------
ALTER TABLE plan_items ADD COLUMN suggested boolean NOT NULL DEFAULT false;
UPDATE plan_items SET suggested = true WHERE note LIKE 'Suggested · %';

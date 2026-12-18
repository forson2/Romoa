-- 017: a real "trending" order.
--   destination_views: one row per signed-in traveller per destination per day they open its page.
--   editorial_rank: a starting order (1 = most trending) used until bookings, likes and views take over.
CREATE TABLE IF NOT EXISTS destination_views (
  destination_id int  NOT NULL REFERENCES destinations(id) ON DELETE CASCADE,
  user_id        uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  day            date NOT NULL DEFAULT current_date,
  PRIMARY KEY (destination_id, user_id, day)
);
CREATE INDEX IF NOT EXISTS destination_views_recent ON destination_views (destination_id, day);
ALTER TABLE destinations ADD COLUMN IF NOT EXISTS editorial_rank int CHECK (editorial_rank > 0);

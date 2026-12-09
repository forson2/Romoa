-- Business profile (what travellers see) and conversations that can start before a booking.

-- ---------- business profile ----------
ALTER TABLE businesses
  ADD COLUMN logo_url   text CHECK (logo_url IS NULL OR logo_url ~ '^(https://|/media/)'),
  ADD COLUMN amenities  text[] NOT NULL DEFAULT '{}',
  ADD COLUMN languages  text[] NOT NULL DEFAULT '{en}',
  ADD COLUMN directions text NOT NULL DEFAULT '' CHECK (length(directions) <= 200),
  ADD COLUMN open_24h   boolean NOT NULL DEFAULT true,
  ADD COLUMN hours      jsonb NOT NULL DEFAULT '[]',
  ADD COLUMN whatsapp   boolean NOT NULL DEFAULT false,
  ADD COLUMN rules      jsonb NOT NULL DEFAULT '{}';

-- ---------- conversations: one per traveller and place ----------
CREATE TABLE conversations (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  traveller_id   uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  business_id    uuid NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  guest_muted    boolean NOT NULL DEFAULT false,
  created_at     timestamptz NOT NULL DEFAULT now(),
  last_at        timestamptz NOT NULL DEFAULT now(),
  UNIQUE (traveller_id, business_id)
);
CREATE INDEX conversations_business ON conversations (business_id, last_at DESC);

ALTER TABLE messages ADD COLUMN conversation_id uuid REFERENCES conversations(id) ON DELETE CASCADE;

-- Messages written about a booking move into the conversation with that place.
INSERT INTO conversations (traveller_id, business_id, created_at, last_at)
SELECT bk.traveller_id, bk.business_id, min(m.created_at), max(m.created_at)
FROM messages m JOIN bookings bk ON bk.id = m.booking_id
GROUP BY bk.traveller_id, bk.business_id
ON CONFLICT DO NOTHING;

UPDATE messages m SET conversation_id = c.id
FROM bookings bk, conversations c
WHERE bk.id = m.booking_id AND c.traveller_id = bk.traveller_id AND c.business_id = bk.business_id;

ALTER TABLE messages ALTER COLUMN conversation_id SET NOT NULL;
ALTER TABLE messages ALTER COLUMN booking_id DROP NOT NULL;
CREATE INDEX messages_conversation ON messages (conversation_id, id);

-- Reports can be about a conversation (either side reporting the other).
ALTER TABLE guest_reports ALTER COLUMN booking_id DROP NOT NULL;
ALTER TABLE guest_reports ADD COLUMN conversation_id uuid REFERENCES conversations(id) ON DELETE CASCADE;
ALTER TABLE guest_reports ADD COLUMN by_guest boolean NOT NULL DEFAULT false;
CREATE UNIQUE INDEX guest_reports_conversation ON guest_reports (conversation_id, reporter_id) WHERE conversation_id IS NOT NULL;

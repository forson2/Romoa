-- 019: messages from Romoa to everyone at once. They show at the top of each person's inbox and in notifications.
CREATE TABLE IF NOT EXISTS romoa_messages (
  id           bigserial PRIMARY KEY,
  audience     text NOT NULL CHECK (audience IN ('travellers', 'businesses', 'everyone')),
  title        text NOT NULL CHECK (length(btrim(title)) BETWEEN 3 AND 80),
  body         text NOT NULL CHECK (length(btrim(body)) BETWEEN 1 AND 2000),
  sent_by      uuid REFERENCES users(id) ON DELETE SET NULL,
  sent_at      timestamptz NOT NULL DEFAULT now(),
  withdrawn_at timestamptz
);
CREATE INDEX IF NOT EXISTS romoa_messages_recent ON romoa_messages (sent_at DESC) WHERE withdrawn_at IS NULL;

CREATE TABLE IF NOT EXISTS romoa_message_reads (
  message_id bigint NOT NULL REFERENCES romoa_messages(id) ON DELETE CASCADE,
  user_id    uuid   NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  read_at    timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (message_id, user_id)
);

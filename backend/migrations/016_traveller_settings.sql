-- 016: traveller settings that work, emergency contacts, and password reset by email.
ALTER TABLE users
  ADD COLUMN IF NOT EXISTS prefs jsonb NOT NULL DEFAULT '{}'::jsonb,            -- {"currency": "KES"}
  ADD COLUMN IF NOT EXISTS safety_contacts jsonb NOT NULL DEFAULT '[]'::jsonb   -- [{"name": "Mum", "phone": "+254700000000"}]
    CHECK (jsonb_typeof(safety_contacts) = 'array' AND jsonb_array_length(safety_contacts) <= 5);

-- "Forgot password": a 6-digit code by email, one live code per person.
CREATE TABLE IF NOT EXISTS password_resets (
  user_id    uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  code_hash  text NOT NULL,
  expires_at timestamptz NOT NULL,
  attempts   int NOT NULL DEFAULT 0,
  sent_at    timestamptz NOT NULL DEFAULT now()
);

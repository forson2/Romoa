-- Romoa: onboarding.
-- Email verification codes, more Fit For Me needs, travel interests and budget,
-- and the first business details a business gives at sign-up.

-- ---------- more needs ----------
-- A wider list is a superset of the old one, so every stored value stays valid.
CREATE OR REPLACE FUNCTION romoa_valid_needs(p text[]) RETURNS boolean
LANGUAGE sql IMMUTABLE AS $$
  SELECT p <@ ARRAY['kids', 'halal', 'stepfree', 'solo', 'quiet', 'vegan', 'gluten', 'pets', 'photo']::text[]
$$;

CREATE FUNCTION romoa_valid_interests(p text[]) RETURNS boolean
LANGUAGE sql IMMUTABLE AS $$
  SELECT p <@ ARRAY['beach', 'nature', 'adventure', 'culture', 'night', 'spa']::text[]
$$;

-- ---------- more kinds of business ----------
ALTER TYPE business_kind ADD VALUE IF NOT EXISTS 'lodge';
ALTER TYPE business_kind ADD VALUE IF NOT EXISTS 'chef';

-- ---------- people ----------
ALTER TABLE users
  ADD COLUMN email_verified_at timestamptz,
  ADD COLUMN interests     text[] NOT NULL DEFAULT '{}' CHECK (romoa_valid_interests(interests)),
  ADD COLUMN budget        text CHECK (budget IN ('low', 'mid', 'high')),
  ADD COLUMN business_name text CHECK (business_name IS NULL OR length(btrim(business_name)) BETWEEN 2 AND 120),
  ADD COLUMN business_kind business_kind,
  ADD COLUMN city          text CHECK (city IS NULL OR length(btrim(city)) BETWEEN 1 AND 80);

-- Accounts made before verification existed keep working.
UPDATE users SET email_verified_at = created_at WHERE email_verified_at IS NULL;

-- One live code per user. Only a hash is stored, never the code itself.
CREATE TABLE email_codes (
  user_id    uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  code_hash  text NOT NULL,
  expires_at timestamptz NOT NULL,
  attempts   int NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  sent_at    timestamptz NOT NULL DEFAULT now()
);

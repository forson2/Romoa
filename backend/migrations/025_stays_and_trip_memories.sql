-- Villas count as stays everywhere a stay is looked for.
CREATE OR REPLACE FUNCTION romoa_is_stay(k business_kind) RETURNS boolean LANGUAGE sql IMMUTABLE AS $$
  SELECT k IN ('hotel', 'guesthouse', 'lodge', 'villa', 'apartment')
$$;

-- A trip is saved to Memories once, after it is over.
ALTER TABLE trips ADD COLUMN IF NOT EXISTS memory_saved_at timestamptz;

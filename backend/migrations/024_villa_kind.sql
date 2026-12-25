-- Stays only: a business is a type of stay. Villas and holiday homes get their own type.
ALTER TYPE business_kind ADD VALUE IF NOT EXISTS 'villa';

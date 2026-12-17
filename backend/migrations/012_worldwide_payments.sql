-- Romoa is for travellers and businesses everywhere, so payments are not tied to one country.
-- Guests pay by card, Apple Pay / Google Pay, PayPal, bank transfer, or mobile money where it exists.
-- Businesses are paid to a bank account, PayPal, a debit card (only the last 4 digits are kept here)
-- or mobile money. Old M-Pesa entries become "mobile".

UPDATE payments SET provider = 'mobile' WHERE provider = 'mpesa';
ALTER TABLE payments DROP CONSTRAINT IF EXISTS payments_provider_check;
ALTER TABLE payments ADD CONSTRAINT payments_provider_check
  CHECK (provider IN ('test', 'card', 'wallet', 'paypal', 'bank', 'mobile'));

UPDATE users SET payout = jsonb_set(payout, '{method}', '"mobile"')
WHERE payout->>'method' = 'mpesa';

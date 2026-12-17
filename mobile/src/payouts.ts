/** Where a business gets paid. Works in every country: bank first, then PayPal, debit card, and mobile money where it exists. */
export type PayoutMethod = 'bank' | 'paypal' | 'card' | 'mobile';

export type Keyboard = 'default' | 'email-address' | 'number-pad' | 'phone-pad';

export interface PayoutWay {
  key: PayoutMethod;
  label: string;
  sub: string;
  field: string;
  placeholder: string;
  keyboard: Keyboard;
  note?: string;
}

export const PAYOUT_WAYS: PayoutWay[] = [
  {
    key: 'bank',
    label: 'Bank account',
    sub: 'Any bank, in any country. Paid in your own currency.',
    field: 'Bank account (IBAN, or account number and SWIFT code)',
    placeholder: 'e.g. GB33 BUKB 2020 1555 5555 55',
    keyboard: 'default',
  },
  { key: 'paypal', label: 'PayPal', sub: 'Paid to your PayPal email', field: 'PayPal email', placeholder: 'you@example.com', keyboard: 'email-address' },
  {
    key: 'card',
    label: 'Debit card',
    sub: 'Paid straight to your Visa or Mastercard',
    field: 'Last 4 digits of your debit card',
    placeholder: '4242',
    keyboard: 'number-pad',
    note: "You add the full card on our payment partner's secure page. Romoa never stores card numbers.",
  },
  {
    key: 'mobile',
    label: 'Mobile money',
    sub: 'Where it is available in your country',
    field: 'Mobile money number, with country code',
    placeholder: '+XX XXX XXX XXX',
    keyboard: 'phone-pad',
  },
];

export const payoutWay = (m: PayoutMethod | null | undefined) => PAYOUT_WAYS.find((w) => w.key === m) ?? PAYOUT_WAYS[0];

/** A short reason the details can't be saved yet, or null when they look right. The server checks again. */
export function payoutProblem(method: PayoutMethod, account: string): string | null {
  const a = account.trim();
  if (method === 'card') return /^\d{4}$/.test(a) ? null : 'Type the last 4 digits of the card';
  if (method === 'paypal') return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(a) ? null : 'Type the email you use for PayPal';
  if (method === 'mobile') return a.replace(/[^\d]/g, '').length >= 8 ? null : 'Type the full number with the country code';
  return a.replace(/\s/g, '').length >= 8 ? null : 'Type the full account number';
}

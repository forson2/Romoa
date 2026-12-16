import type { HelpKind } from './types';

export const HELP_KIND: Record<HelpKind, { label: string; tone: 'blue' | 'green' | 'grey' | 'amber' }> = {
  booking: { label: 'Booking', tone: 'blue' },
  payment: { label: 'Payment', tone: 'green' },
  account: { label: 'Account', tone: 'grey' },
  listing: { label: 'Listing', tone: 'amber' },
  other: { label: 'Other', tone: 'grey' },
};

/** Ready answers an admin can drop into a reply and then edit. */
export const SAVED_ANSWERS: { label: string; text: string }[] = [
  {
    label: 'Change dates',
    text: 'I can help with that. Tell me the new dates and I will ask the place if they are free. Nothing changes until you confirm.',
  },
  {
    label: 'Never pay cash',
    text: 'Please never pay cash or send money outside Romoa. Everything you booked is already paid in the app. If anyone asks again, tell us right away.',
  },
  {
    label: 'Email code',
    text: 'Codes can take a minute. Check your spam folder, and make sure the email address in your profile is right. Then tap "Send a new code".',
  },
  {
    label: 'Payout timing',
    text: 'Payouts go out the Friday after the guest checks in. Mobile money usually arrives the same day; banks can take 1–2 working days.',
  },
  {
    label: 'Listing sent back',
    text: 'We sent your listing back with one thing to fix. Open Listings in Romoa, make the change, and send it for checking again.',
  },
];

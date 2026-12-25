import type { BookingStatus, CancelPolicy, Need } from './types';

export const NEEDS: { key: Need; label: string; met: string; unmet: string }[] = [
  { key: 'kids', label: 'Travelling with kids', met: 'Family rooms, cots', unmet: 'No family rooms' },
  { key: 'halal', label: 'Halal food', met: 'Halal menu', unmet: 'No halal menu' },
  { key: 'stepfree', label: 'Step-free access', met: 'Step-free entrance', unmet: 'Has steps at entry' },
  { key: 'solo', label: 'Solo woman', met: 'Lit entrance, 24h desk', unmet: 'No 24h desk' },
  { key: 'quiet', label: 'Quiet & calm', met: 'Quiet rooms', unmet: 'Lively area' },
  { key: 'vegan', label: 'Vegan options', met: 'Vegan menu', unmet: 'No vegan menu' },
  { key: 'gluten', label: 'Gluten-free', met: 'Gluten-free meals', unmet: 'No gluten-free meals' },
  { key: 'pets', label: 'Pet-friendly', met: 'Pets welcome', unmet: 'No pets' },
  { key: 'photo', label: 'Photo spots', met: 'Photo spot on site or nearby', unmet: 'No photo spot nearby' },
];

export const needInfo = (key: Need) => NEEDS.find((n) => n.key === key) ?? NEEDS[0];

export function money(cents: number, currency: string): string {
  const amount = cents / 100;
  try {
    return new Intl.NumberFormat('en', {
      style: 'currency',
      currency,
      maximumFractionDigits: amount % 1 === 0 ? 0 : 2,
    }).format(amount);
  } catch {
    return `${currency} ${amount.toFixed(2)}`;
  }
}

/** Local calendar date as YYYY-MM-DD (never shifted by time zones). */
export function isoDate(d: Date): string {
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}

export function addDays(d: Date, days: number): Date {
  const copy = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  copy.setDate(copy.getDate() + days);
  return copy;
}

/** Parse YYYY-MM-DD as a local date. */
export function parseDate(s: string): Date {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, (m ?? 1) - 1, d ?? 1);
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export const shortDate = (s: string) => {
  const d = parseDate(s);
  return `${DAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]}`;
};
export const dayName = (d: Date) => DAYS[d.getDay()];
export const monthName = (d: Date) => MONTHS[d.getMonth()];
export const hhmm = (t: string) => t.slice(0, 5);

export const STATUS: Record<BookingStatus, { label: string; bg: string; fg: string }> = {
  pending_payment: { label: 'Waiting for payment', bg: '#FEF3C7', fg: '#92400E' },
  held: { label: 'Confirmed', bg: '#DCFCE7', fg: '#166534' },
  checked_in: { label: 'Checked in', bg: '#DBEAFE', fg: '#1D4ED8' },
  completed: { label: 'Completed', bg: '#F1F5F9', fg: '#334155' },
  cancelled: { label: 'Cancelled', bg: '#F1F5F9', fg: '#475569' },
  refunded: { label: 'Refunded', bg: '#F1F5F9', fg: '#475569' },
  expired: { label: 'Expired', bg: '#F1F5F9', fg: '#475569' },
};

export const POLICY: Record<CancelPolicy, string> = {
  free_3_days: 'Free cancellation up to 3 days before check-in',
  free_7_days: 'Free cancellation up to 7 days before check-in',
  non_refundable: 'Non-refundable',
};

export const KIND: Record<string, string> = {
  hotel: 'Hotel',
  guesthouse: 'Guesthouse or B&B',
  lodge: 'Resort or lodge',
  villa: 'Villa or holiday home',
  apartment: 'Apartment',
  spa: 'Massage & spa',
  beauty: 'Beauty & hair',
  photographer: 'Photographer',
  guide: 'Tour guide',
  driver: 'Driver',
  chef: 'Private chef',
};

const PALETTES: Record<string, [string, string, string]> = {
  kyoto: ['#1E3A8A', '#E8A0A8', '#FCD9B8'],
  zanzibar: ['#0EA5E9', '#7DD3FC', '#FDE68A'],
  mombasa: ['#1E3A8A', '#38BDF8', '#FDE68A'],
  lisbon: ['#F97316', '#FDBA74', '#FEF3C7'],
};
const FALLBACK: [string, string, string][] = [
  ['#2563EB', '#93C5FD', '#E0F2FE'],
  ['#0F766E', '#5EEAD4', '#F0FDFA'],
  ['#B45309', '#FCD34D', '#FFFBEB'],
  ['#7C3AED', '#C4B5FD', '#F5F3FF'],
];

/** A stable gradient for a place, used when there is no photo. */
export function palette(key: string | null | undefined): [string, string, string] {
  if (key && PALETTES[key]) return PALETTES[key];
  let h = 0;
  for (const ch of key ?? '') h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return FALLBACK[h % FALLBACK.length];
}

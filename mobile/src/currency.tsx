// "Show prices also in": convert a place's price to the traveller's own money, roughly, with Romoa's daily rates.
import { useEffect, useState } from 'react';

import { api } from './api';
import { useAuth } from './auth';
import { money } from './format';

export const CURRENCY_NAMES: Record<string, string> = {
  USD: 'US dollar', EUR: 'Euro', GBP: 'British pound', KES: 'Kenyan shilling', TZS: 'Tanzanian shilling', UGX: 'Ugandan shilling',
  RWF: 'Rwandan franc', ZAR: 'South African rand', MAD: 'Moroccan dirham', EGP: 'Egyptian pound', GEL: 'Georgian lari',
  ALL: 'Albanian lek', TRY: 'Turkish lira', ISK: 'Icelandic króna', JPY: 'Japanese yen', THB: 'Thai baht', VND: 'Vietnamese dong',
  IDR: 'Indonesian rupiah', AED: 'UAE dirham', BRL: 'Brazilian real', ARS: 'Argentine peso', MXN: 'Mexican peso', PEN: 'Peruvian sol',
  CAD: 'Canadian dollar', NGN: 'Nigerian naira', GHS: 'Ghanaian cedi', INR: 'Indian rupee', AUD: 'Australian dollar',
};

type Rates = { usd_per: Record<string, number>; as_of: string };
let cached: Rates | null = null;
let pending: Promise<Rates> | null = null;

function loadRates(): Promise<Rates> {
  if (cached) return Promise.resolve(cached);
  pending ??= api.rates().then((r) => (cached = r)).finally(() => (pending = null));
  return pending;
}

/** The currencies Romoa has a rate for, and the date of the rates. */
export function useRates(): Rates | null {
  const [rates, setRates] = useState<Rates | null>(cached);
  useEffect(() => {
    let alive = true;
    loadRates().then((r) => alive && setRates(r)).catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);
  return rates;
}

/** approx(cents, currency) → "≈ KES 12,900" in the traveller's chosen money, or null (same money, none chosen, no rate). */
export function useApprox(): (cents: number, currency: string) => string | null {
  const { user } = useAuth();
  const want = user?.prefs?.currency ?? null;
  const rates = useRates();
  return (cents, currency) => {
    if (!want || !rates || want === currency) return null;
    const from = rates.usd_per[currency];
    const to = rates.usd_per[want];
    if (!from || !to) return null;
    const value = (cents / 100) * (from / to);
    // Round: this is a guide, not a quote.
    const step = value >= 10000 ? 100 : value >= 1000 ? 10 : 1;
    return `≈ ${money(Math.round(value / step) * step * 100, want)}`;
  };
}

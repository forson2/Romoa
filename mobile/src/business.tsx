import { type ReactNode, createContext, useCallback, useContext, useEffect, useState } from 'react';

import { api } from './api';
import { money } from './format';
import type { BusinessMe, Need } from './types';

interface BizState {
  me: BusinessMe | null;
  refresh: () => Promise<void>;
}

const Ctx = createContext<BizState>({ me: null, refresh: async () => undefined });

/** Who is using the business side: the owner, or someone on their team. */
export function BizProvider({ children }: { children: ReactNode }) {
  const [me, setMe] = useState<BusinessMe | null>(null);
  const refresh = useCallback(async () => {
    try {
      setMe(await api.biz.me());
    } catch {
      // Screens show their own errors; the tabs fall back to the owner's set.
    }
  }, []);
  useEffect(() => {
    refresh();
  }, [refresh]);
  return <Ctx.Provider value={{ me, refresh }}>{children}</Ctx.Provider>;
}

export const useBiz = () => useContext(Ctx);

export const NEED_LABEL: Record<Need, string> = {
  kids: 'Travelling with kids',
  halal: 'Halal food',
  stepfree: 'Step-free access',
  solo: 'Solo woman',
  quiet: 'Quiet & calm',
  vegan: 'Vegan',
  gluten: 'Gluten-free',
  pets: 'Pet-friendly',
  photo: 'Photo spots',
};

export const AVATAR = ['#D97706', '#0E7490', '#1D4ED8', '#6D28D9', '#15803D', '#B91C1C', '#BE185D'];
export const avatarColor = (name: string) => AVATAR[[...name].reduce((n, c) => n + c.charCodeAt(0), 0) % AVATAR.length];

/** "$240" without cents when it's a round number. */
export const cash = (cents: number, currency: string) => money(cents, currency).replace(/\.00$/, '');

/** Hours left until an ISO time, at least 0. */
export const hoursLeft = (iso: string | null | undefined) =>
  iso ? Math.max(0, Math.round((new Date(iso).getTime() - Date.now()) / 3_600_000)) : 0;

export const shortDates = (ci: string, co: string) => {
  const a = new Date(`${ci}T00:00:00`);
  const b = new Date(`${co}T00:00:00`);
  const m = (d: Date) => d.toLocaleDateString('en-GB', { month: 'short' });
  return a.getMonth() === b.getMonth() ? `${a.getDate()}–${b.getDate()} ${m(b)}` : `${a.getDate()} ${m(a)} – ${b.getDate()} ${m(b)}`;
};

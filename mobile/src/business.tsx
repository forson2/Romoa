import { type ReactNode, createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { api } from './api';
import { money } from './format';
import type { BusinessMe, Need } from './types';

/** What's waiting, for the tab badges and the bell: unread guest messages, new bookings, everything unread. */
export interface BizCounts {
  messages: number;
  bookings: number;
  all: number;
}

interface BizState {
  me: BusinessMe | null;
  refresh: () => Promise<void>;
  counts: BizCounts;
  refreshCounts: () => Promise<void>;
}

const NONE: BizCounts = { messages: 0, bookings: 0, all: 0 };
const Ctx = createContext<BizState>({ me: null, refresh: async () => undefined, counts: NONE, refreshCounts: async () => undefined });
/** How often the business side checks for new bookings and messages while the app is open. */
const EVERY_MS = 20_000;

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

  const [counts, setCounts] = useState<BizCounts>(NONE);
  const refreshCounts = useCallback(async () => {
    try {
      const unread = (await api.notifications()).filter((n) => n.unread);
      setCounts({
        messages: unread.filter((n) => n.kind === 'message' || n.kind === 'romoa').length,
        bookings: unread.filter((n) => n.kind === 'booking').length,
        all: unread.length,
      });
    } catch {
      // Keep the last counts; the next check tries again.
    }
  }, []);
  // Check now, then every 20 seconds while the app is in front, so new bookings and messages show up by themselves.
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  useEffect(() => {
    const start = () => {
      refreshCounts();
      if (!timer.current) timer.current = setInterval(refreshCounts, EVERY_MS);
    };
    const stop = () => {
      if (timer.current) clearInterval(timer.current);
      timer.current = null;
    };
    start();
    const sub = AppState.addEventListener('change', (s) => (s === 'active' ? start() : stop()));
    return () => {
      stop();
      sub.remove();
    };
  }, [refreshCounts]);

  return <Ctx.Provider value={{ me, refresh, counts, refreshCounts }}>{children}</Ctx.Provider>;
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

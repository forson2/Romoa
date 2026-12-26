// Your trips, shared by Book, Map, Profile and Home, so a change in one shows everywhere at once.
import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';

import { ApiError, api } from './api';
import { useAuth } from './auth';
import type { CheckKey, Trip, TripDetail } from './types';
import { smooth } from './ui';

interface TripsState {
  ready: boolean;
  trips: Trip[];
  /** The trip you're looking at in Book and Profile. */
  current: TripDetail | null;
  loadingCurrent: boolean;
  error: ApiError | null;
  choose: (id: string) => void;
  /** Reload the list and the open trip. */
  refresh: () => Promise<void>;
  /** Put a fresh copy of a trip on screen (every trip change returns one). */
  apply: (t: TripDetail) => void;
  /** Make a change and show the result; throws so the caller can show the error. */
  run: (fn: (tripId: string) => Promise<TripDetail>) => Promise<TripDetail | null>;
  remove: (id: string) => Promise<void>;
}

const TripsContext = createContext<TripsState | null>(null);

const summary = (t: TripDetail): Trip => ({
  id: t.id,
  destination: t.destination,
  start_date: t.start_date,
  end_date: t.end_date,
  day_count: t.day_count,
  adults: t.adults,
  kids: t.kids,
  checks: t.checks,
  item_count: t.items.length,
  created_at: t.created_at,
});

export function TripsProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const signedIn = !!user?.email_verified;
  const [ready, setReady] = useState(false);
  const [trips, setTrips] = useState<Trip[]>([]);
  const [currentId, setCurrentId] = useState<string | null>(null);
  const [current, setCurrent] = useState<TripDetail | null>(null);
  const [loadingCurrent, setLoadingCurrent] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const call = useRef(0);

  const loadDetail = useCallback(async (id: string) => {
    const n = ++call.current;
    setLoadingCurrent(true);
    try {
      const t = await api.trip(id);
      if (n === call.current) setCurrent(t);
    } catch (e) {
      if (n === call.current) setError(e instanceof ApiError ? e : null);
    } finally {
      if (n === call.current) setLoadingCurrent(false);
    }
  }, []);

  const refresh = useCallback(async () => {
    if (!signedIn) return;
    setError(null);
    try {
      const list = await api.trips();
      setTrips(list);
      const keep = list.find((t) => t.id === currentId) ?? nextTrip(list) ?? list[0] ?? null;
      setCurrentId(keep?.id ?? null);
      if (keep) await loadDetail(keep.id);
      else setCurrent(null);
    } catch (e) {
      setError(e instanceof ApiError ? e : null);
    } finally {
      setReady(true);
    }
  }, [signedIn, currentId, loadDetail]);

  // Load once you're signed in; forget everything when you sign out.
  useEffect(() => {
    if (signedIn) {
      refresh();
    } else {
      setTrips([]);
      setCurrent(null);
      setCurrentId(null);
      setReady(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signedIn, user?.id]);

  const choose = useCallback(
    (id: string) => {
      setCurrentId(id);
      const cached = trips.find((t) => t.id === id);
      if (cached && current?.id !== id) setCurrent(null);
      loadDetail(id);
    },
    [trips, current?.id, loadDetail],
  );

  const apply = useCallback((t: TripDetail) => {
    smooth(260); // new or removed plan items glide into place
    setCurrentId(t.id);
    setCurrent(t);
    setTrips((list) => {
      const s = summary(t);
      return list.some((x) => x.id === t.id) ? list.map((x) => (x.id === t.id ? s : x)) : [s, ...list];
    });
  }, []);

  const run = useCallback(
    async (fn: (tripId: string) => Promise<TripDetail>) => {
      if (!currentId) return null;
      const t = await fn(currentId);
      apply(t);
      return t;
    },
    [currentId, apply],
  );

  const remove = useCallback(
    async (id: string) => {
      await api.deleteTrip(id);
      const rest = trips.filter((t) => t.id !== id);
      setTrips(rest);
      if (currentId === id) {
        setCurrent(null);
        setCurrentId(rest[0]?.id ?? null);
        if (rest[0]) loadDetail(rest[0].id);
      }
    },
    [trips, currentId, loadDetail],
  );

  const value = useMemo<TripsState>(
    () => ({ ready, trips, current, loadingCurrent, error, choose, refresh, apply, run, remove }),
    [ready, trips, current, loadingCurrent, error, choose, refresh, apply, run, remove],
  );
  return <TripsContext.Provider value={value}>{children}</TripsContext.Provider>;
}

export function useTrips(): TripsState {
  const ctx = useContext(TripsContext);
  if (!ctx) throw new Error('useTrips must be used inside TripsProvider');
  return ctx;
}

/** The trip that is on now or comes next; then one with no dates yet. Null when every trip is over. */
export function nextTrip(list: Trip[]): Trip | null {
  const d = new Date();
  const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const ahead = list.filter((t) => t.start_date && (t.end_date ?? t.start_date) >= today).sort((a, b) => (a.start_date ?? '').localeCompare(b.start_date ?? ''));
  return ahead[0] ?? list.find((t) => !t.start_date) ?? null;
}

/** "Mombasa · Dec", "Zanzibar · idea". */
export function tripLabel(t: Trip): string {
  if (!t.start_date) return `${t.destination.name} · idea`;
  const m = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][Number(t.start_date.slice(5, 7)) - 1];
  return `${t.destination.name} · ${m}`;
}

export interface CheckItem {
  key: CheckKey;
  label: string;
  on: boolean;
  /** A good time of day to do it, how Home words it, and one line about it. */
  at: string;
  title: string;
  hint: string;
}

/** The "before you go" checklist for a trip. Paying is ticked by the booking itself. */
export function checklist(trip: TripDetail, kidsInNeeds: boolean): CheckItem[] {
  const live = trip.bookings.filter((b) => !['cancelled', 'refunded', 'expired'].includes(b.status));
  const paid = live.some((b) => ['held', 'checked_in', 'completed'].includes(b.status));
  const kids = trip.kids > 0 || kidsInNeeds;
  const place = trip.destination.name;
  const stay = live[0]?.business_name;
  const defs: [CheckKey, string, string, string, string][] = [
    ['paid', live.length ? 'Pay for your stay' : 'Book and pay for a stay', '08:30', stay ? 'Pay for your stay' : 'Book a stay', stay ? `${stay} · ${paid ? 'paid' : 'not paid yet'}` : 'Book and pay to hold the room'],
    ['contact', 'Add an emergency contact for SOS', '11:15', 'Add an emergency contact for SOS', 'Takes a minute'],
    ['offline', `Save the ${place} map for offline use`, '12:00', `Save the ${place} map for offline use`, 'Works with no signal'],
    ['pack', kids ? 'Pack kids items: sun hats, swim nappies' : 'Pack: adapter, sun cream, copies of your ID', '17:30', kids ? 'Pack the kids items' : 'Pack your bag', kids ? 'Sun hats, swim nappies' : 'Adapter, sun cream, copies of your ID'],
    ['taxi', 'Book the airport taxi', '19:30', 'Book the airport taxi', stay ? `Airport to ${stay}` : `Airport to ${place}`],
    ['guide', `Read the ${place} guide`, '20:00', `Read the ${place} guide`, 'What to see, eat and avoid'],
    ['invite', 'Invite your travel partner', '20:15', 'Invite your travel partner', 'You both see the same plan'],
  ];
  return defs.map(([key, label, at, title, hint]) => ({ key, label, at, title, hint, on: key === 'paid' ? paid : trip.checks.includes(key) }));
}

/** Which day of the trip today is (0-based), or null when the trip isn't on. */
export function todayIndex(trip: { start_date: string | null; day_count: number }): number | null {
  if (!trip.start_date) return null;
  const [y, m, d] = trip.start_date.split('-').map(Number);
  const start = new Date(y, m - 1, d);
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const i = Math.round((today.getTime() - start.getTime()) / 86_400_000);
  return i >= 0 && i < trip.day_count ? i : null;
}

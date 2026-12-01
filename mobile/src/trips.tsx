// Your trips, shared by Book, Map, Profile and Home, so a change in one shows everywhere at once.
import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';

import { ApiError, api } from './api';
import { useAuth } from './auth';
import type { Trip, TripDetail } from './types';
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
      const keep = list.find((t) => t.id === currentId) ?? list[0] ?? null;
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

/** "Mombasa · Dec", "Zanzibar · idea". */
export function tripLabel(t: Trip): string {
  if (!t.start_date) return `${t.destination.name} · idea`;
  const m = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][Number(t.start_date.slice(5, 7)) - 1];
  return `${t.destination.name} · ${m}`;
}

// Where the traveller is right now, roughly: for Local tips, Money and Translate to follow them.
// Asks for location only when one of those screens opens, and keeps the answer for 30 minutes.
import * as Location from 'expo-location';
import { useCallback, useEffect, useState } from 'react';

import { readCache, writeCache } from './cache';

export interface Here {
  lat: number;
  lng: number;
  /** ISO country code, like "KE", when the phone could look it up. */
  country: string | null;
  at: number;
}
export type HereStatus = 'finding' | 'ok' | 'off' | 'failed';

const FRESH = 30 * 60 * 1000;
let mem: Here | null = null;
let pending: Promise<Here | null> | null = null;

async function locate(ask: boolean): Promise<Here | null> {
  let perm = await Location.getForegroundPermissionsAsync();
  if (perm.status !== 'granted' && ask && perm.canAskAgain) perm = await Location.requestForegroundPermissionsAsync();
  if (perm.status !== 'granted') return null;
  const pos =
    (await Location.getLastKnownPositionAsync({ maxAge: FRESH }).catch(() => null)) ??
    (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }));
  let country: string | null = null;
  try {
    const [place] = await Location.reverseGeocodeAsync({ latitude: pos.coords.latitude, longitude: pos.coords.longitude });
    country = place?.isoCountryCode?.toUpperCase() ?? null;
  } catch {
    // No internet or no geocoder: the nearest destination still works.
  }
  const here = { lat: pos.coords.latitude, lng: pos.coords.longitude, country, at: Date.now() };
  writeCache('here', here);
  return here;
}

/** The traveller's rough location. Status 'off' means they said no (or location is off): screens fall back quietly. */
export function useHere(ask = true): { here: Here | null; status: HereStatus; retry: () => void } {
  const [here, setHere] = useState<Here | null>(mem);
  const [status, setStatus] = useState<HereStatus>(mem ? 'ok' : 'finding');

  const run = useCallback(
    (force: boolean) => {
      if (!force && mem && Date.now() - mem.at < FRESH) {
        setHere(mem);
        setStatus('ok');
        return;
      }
      setStatus('finding');
      pending ??= locate(ask || force).finally(() => (pending = null));
      pending
        .then(async (h) => {
          if (h) {
            mem = h;
            setHere(h);
            setStatus('ok');
            return;
          }
          setStatus('off');
        })
        .catch(async () => {
          // Use the last place we knew, if any.
          const old = await readCache<Here>('here');
          if (old) {
            mem = old.data;
            setHere(old.data);
            setStatus('ok');
          } else setStatus('failed');
        });
    },
    [ask],
  );

  useEffect(() => run(false), [run]);
  return { here, status, retry: () => run(true) };
}

/** Distance in km between two points. */
export function km(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const r = (x: number) => (x * Math.PI) / 180;
  const h = Math.sin(r(b.lat - a.lat) / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(r(b.lng - a.lng) / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(h));
}

/** Within this distance we say "you're here" and switch to that place automatically. */
export const NEAR_KM = 300;

export const kmLabel = (n: number) => (n < 1 ? 'here' : n < 10 ? `${n.toFixed(1)} km` : `${Math.round(n).toLocaleString('en-US')} km`);

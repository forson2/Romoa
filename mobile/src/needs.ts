// "Your needs": what a traveller must have, used by Explore and the fit score ("Is it right for you?").
// The first chips are the needs people pick most; "More needs" opens every one (src/tags.ts).
// A need is met when the destination has its tag, or (for stay needs like halal) when a stay there confirms it.
import { useEffect, useState } from 'react';

import { readCache, writeCache } from './cache';
import { tagInfo } from './tags';
import type { DestinationCard, Need } from './types';

export interface NeedOption {
  key: string;
  emoji: string;
  label: string;
  /** Destination tag that meets it. */
  tag?: string;
  /** Stay need that meets it (confirmed by stays there). */
  stay?: Need;
}

/** The needs most travellers pick first, in that order. */
export const TOP_NEEDS: NeedOption[] = [
  { key: 'kids', emoji: '🧒', label: 'Kid friendly', tag: 'kids', stay: 'kids' },
  { key: 'verysafe', emoji: '🛡️', label: 'Very safe', tag: 'verysafe' },
  { key: 'budget', emoji: '💰', label: 'Budget friendly', tag: 'budget' },
  { key: 'quiet', emoji: '🤫', label: 'Quiet & calm', tag: 'quiet', stay: 'quiet' },
  { key: 'wheelchair', emoji: '♿', label: 'Wheelchair accessible', tag: 'wheelchair', stay: 'stepfree' },
  { key: 'halal', emoji: '🥙', label: 'Halal food', stay: 'halal' },
  { key: 'restaurants', emoji: '🍽️', label: 'Restaurants nearby', tag: 'restaurants' },
  { key: 'parking', emoji: '🅿️', label: 'Easy parking', tag: 'parking' },
  { key: 'transit', emoji: '🚆', label: 'Public transport', tag: 'transit' },
  { key: 'safenight', emoji: '🌙', label: 'Safe at night', tag: 'safenight' },
  { key: 'romantic', emoji: '🌹', label: 'Romantic', tag: 'romantic' },
  { key: 'vegan', emoji: '🌱', label: 'Vegan food', stay: 'vegan' },
  { key: 'solo', emoji: '🧍', label: 'Solo woman', stay: 'solo' },
];
const TOP = new Map(TOP_NEEDS.map((n) => [n.key, n]));

/** Any need by key: one of the top ones, or any tag from the full list. */
export function needOption(key: string): NeedOption | undefined {
  const top = TOP.get(key);
  if (top) return top;
  const t = tagInfo(key);
  return t ? { key, emoji: t.emoji, label: t.label, tag: key } : undefined;
}

export const needMet = (d: Pick<DestinationCard, 'tags' | 'needs_available'>, o: NeedOption) =>
  (!!o.tag && (d.tags ?? []).includes(o.tag)) || (!!o.stay && d.needs_available.includes(o.stay));

/** From the needs saved on the profile (stay needs) to need keys. */
export const fromStayNeeds = (needs: Need[]) =>
  needs.map((n) => TOP_NEEDS.find((o) => o.stay === n)?.key).filter((k): k is string => !!k);

// Saved on the phone, shared by every screen.
const FILE = 'my-needs';
let mem: string[] | null = null;
const listeners = new Set<(v: string[]) => void>();

/** The traveller's needs (keys). Starts from the profile's stay needs the first time. */
export function useMyNeeds(profileNeeds: Need[] = []): [string[], (next: string[]) => void] {
  const [v, setV] = useState<string[]>(mem ?? fromStayNeeds(profileNeeds));
  useEffect(() => {
    const on = (x: string[]) => setV(x);
    listeners.add(on);
    if (mem == null)
      readCache<string[]>(FILE).then((c) => {
        if (mem != null) return;
        mem = c?.data ?? fromStayNeeds(profileNeeds);
        listeners.forEach((l) => l(mem as string[]));
      });
    return () => {
      listeners.delete(on);
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const save = (next: string[]) => {
    mem = next;
    writeCache(FILE, next);
    listeners.forEach((l) => l(next));
  };
  return [v, save];
}

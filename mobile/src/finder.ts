// Shared filtering for Explore and "Find my place".
// Where, kind of place and things to do narrow the list; preferences only rank it.
import { TYPE_FAMILIES } from './tags';
import type { DestinationCard } from './types';
import { type Continent, continentOf } from './world';

export interface FindState {
  continent: Continent | 'Other' | null;
  country: string | null;
  /** Families picked (Nature, Urban...). With no sub-types picked, any type in them counts. */
  families: string[];
  /** Exact place types picked (beach, city...). These win over families. */
  types: string[];
  dos: string[];
  prefs: string[];
}
export const EMPTY_FIND: FindState = { continent: null, country: null, families: [], types: [], dos: [], prefs: [] };

const has = (d: DestinationCard, k: string) => (d.tags ?? []).includes(k);

export const familyTypes = (families: string[]) => TYPE_FAMILIES.filter((f) => families.includes(f.key)).flatMap((f) => f.types);

/** The place types that count right now: the picked sub-types, else every type in the picked families. */
export function wantedTypes(s: FindState): string[] {
  if (s.types.length) return s.types;
  return familyTypes(s.families);
}

export const whereOk = (d: DestinationCard, s: FindState) =>
  (!s.continent || continentOf(d.country) === s.continent) && (!s.country || d.country === s.country);
export const typeOk = (d: DestinationCard, s: FindState) => {
  const want = wantedTypes(s);
  return !want.length || want.some((k) => has(d, k));
};
export const doOk = (d: DestinationCard, s: FindState) => !s.dos.length || s.dos.some((k) => has(d, k));

/** Passes every filter except `skip`, so a step's counts show what each of its chips would give. */
export const passes = (d: DestinationCard, s: FindState, skip?: 'where' | 'type' | 'do') =>
  (skip === 'where' || whereOk(d, s)) && (skip === 'type' || typeOk(d, s)) && (skip === 'do' || doOk(d, s));

export const countWhere = (all: DestinationCard[], s: FindState, skip: 'where' | 'type' | 'do', test: (d: DestinationCard) => boolean) =>
  all.filter((d) => passes(d, s, skip) && test(d)).length;

export type Match = { have: string[]; miss: string[] };
export const matchOf = (d: DestinationCard, prefs: string[]): Match => ({
  have: prefs.filter((k) => has(d, k)),
  miss: prefs.filter((k) => !has(d, k)),
});

/** Keeps the given order, but places matching more preferences come first. */
export function rankByPrefs(list: DestinationCard[], prefs: string[], fullOnly = false): DestinationCard[] {
  if (!prefs.length) return list;
  const scored = list.map((d, i) => ({ d, i, n: prefs.filter((k) => has(d, k)).length }));
  return scored
    .filter((x) => !fullOnly || x.n === prefs.length)
    .sort((a, b) => b.n - a.n || a.i - b.i)
    .map((x) => x.d);
}

/** Toggle a value in a list. */
export const flip = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

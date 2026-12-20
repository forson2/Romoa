// "How well does this destination fit me?": one score from 0 to 100, with the reasons in plain words.
// Explore and the destination page both use this, so they always agree.
import { needInfo } from './format';
import { type NeedOption, needMet } from './needs';
import type { Budget, DayCost, DestinationCard, Interest, Need } from './types';

export const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const MONTHS_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

const MOOD_WORD: Record<Interest, string> = { beach: 'beaches', nature: 'nature', culture: 'culture', spa: 'spa', adventure: 'adventure', night: 'nightlife' };

/** US dollars a day each budget level is happy to spend, not counting the stay. */
const BUDGET_LIMIT_USD: Record<Budget, number> = { low: 50, mid: 120, high: Infinity };
const BUDGET_TIER: Record<Budget, keyof DayCost> = { low: 'budget', mid: 'mid', high: 'comfort' };
export const BUDGET_WORD: Record<Budget, string> = { low: 'a low budget', mid: 'a mid-range budget', high: 'a comfortable budget' };

export type MonthKind = 'great' | 'good' | 'ok' | 'avoid';

/** Great = a best month; avoid = a month to skip; good = right next to a great month; ok = the rest. */
export function monthKind(d: Pick<DestinationCard, 'months' | 'avoid_months'>, m: number): MonthKind {
  const great = d.months ?? [];
  if (great.includes(m)) return 'great';
  if ((d.avoid_months ?? []).includes(m)) return 'avoid';
  const prev = m === 1 ? 12 : m - 1;
  const next = m === 12 ? 1 : m + 1;
  return great.includes(prev) || great.includes(next) ? 'good' : 'ok';
}

/** A day's cost in US dollars for a tier, or null when it isn't known. */
export function dayUsd(d: DestinationCard, tier: keyof DayCost, usdPer: Record<string, number> | null): number | null {
  const v = d.day_cost?.[tier];
  const rate = d.local_currency && usdPer ? usdPer[d.local_currency] : null;
  return v != null && rate ? v * rate : null;
}

export interface Fit {
  score: number;
  /** Good things, most useful first: "Matches beaches and culture". */
  reasons: string[];
  /** What doesn't fit, honestly: "No halal stays listed yet". */
  misses: string[];
}

interface Who {
  interests: Interest[];
  needs: Need[];
  budget: Budget | null;
  /** The traveller's needs (src/needs.ts). When given, these are used instead of `needs`. */
  picks?: NeedOption[];
}

/** Score a destination for a traveller. month: 1-12 when they picked one, else null (season then doesn't count). */
export function fitFor(d: DestinationCard, who: Who, month: number | null, usdPer: Record<string, number> | null): Fit {
  const parts: { w: number; v: number }[] = [];
  const reasons: string[] = [];
  const misses: string[] = [];

  // Moods: how many of your moods this place offers.
  if (who.interests.length) {
    const hit = who.interests.filter((i) => d.interests.includes(i));
    parts.push({ w: 30, v: hit.length / Math.min(who.interests.length, 3) });
    if (hit.length) reasons.push(`Matches ${hit.slice(0, 2).map((i) => MOOD_WORD[i]).join(' and ')}`);
    else misses.push('Not one of your usual moods');
  }

  // Needs: the place has it (or a stay here confirms it).
  if (who.picks?.length) {
    const met = who.picks.filter((o) => needMet(d, o));
    parts.push({ w: 30, v: met.length / who.picks.length });
    if (met.length === who.picks.length) reasons.push(who.picks.length === 1 ? met[0].label : `Has all ${who.picks.length} of your needs`);
    else if (met.length) reasons.push(`Has ${met.length} of ${who.picks.length} of your needs`);
    for (const o of who.picks.filter((x) => !met.includes(x)).slice(0, 2)) misses.push(`${o.label}: not here yet`);
  } else if (who.needs.length) {
    const has = who.needs.filter((n) => d.needs_available.includes(n));
    parts.push({ w: 30, v: has.length / who.needs.length });
    if (has.length === who.needs.length) reasons.push(who.needs.length === 1 ? `Stays for ${needInfo(who.needs[0]).label.toLowerCase()}` : 'Stays for all your needs');
    else if (has.length) reasons.push(`Stays for ${has.length} of ${who.needs.length} needs`);
    for (const n of who.needs.filter((x) => !has.includes(x)).slice(0, 2)) misses.push(`${needInfo(n).label}: no stay confirms it yet`);
  }

  // Season: the month you're going.
  if (month) {
    const k = monthKind(d, month);
    parts.push({ w: 25, v: { great: 1, good: 0.65, ok: 0.35, avoid: 0 }[k] });
    if (k === 'great') reasons.unshift(`Great in ${MONTHS[month - 1]}`);
    else if (k === 'good') reasons.push(`Good in ${MONTHS[month - 1]}`);
    else if (k === 'avoid') misses.unshift(`Not a good time in ${MONTHS[month - 1]}`);
  }

  // Budget: a day's spending at your level, against what that level usually spends.
  if (who.budget) {
    const usd = dayUsd(d, BUDGET_TIER[who.budget], usdPer);
    if (usd != null) {
      const limit = BUDGET_LIMIT_USD[who.budget];
      parts.push({ w: 15, v: usd <= limit ? 1 : Math.max(0, limit / usd) });
      if (usd <= limit) reasons.push(`Fits ${BUDGET_WORD[who.budget]}`);
      else misses.push(`Pricey for ${BUDGET_WORD[who.budget]}`);
    }
  }

  // Nothing to go on yet: a middling score that says so.
  if (!parts.length) return { score: 50, reasons: ['Tell us your moods and needs to see how it fits'], misses: [] };
  const total = parts.reduce((n, p) => n + p.w, 0);
  const score = Math.round((parts.reduce((n, p) => n + p.w * Math.min(1, p.v), 0) / total) * 100);
  return { score, reasons, misses };
}

/** Colours for a score, matching Romoa's fit badges elsewhere. */
export function fitTone(score: number): { bg: string; ink: string } {
  if (score >= 80) return { bg: '#DCFCE7', ink: '#166534' };
  if (score >= 60) return { bg: '#E0F2FE', ink: '#075985' };
  if (score >= 40) return { bg: '#FEF3C7', ink: '#92400E' };
  return { bg: '#F1F5F9', ink: '#475569' };
}

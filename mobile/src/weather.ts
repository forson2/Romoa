// Daily forecasts from Open-Meteo (free, no account). Forecasts reach about 16 days ahead.
import { addDays, isoDate, parseDate } from './format';

export interface DayWeather {
  date: string; // YYYY-MM-DD
  icon: string;
  label: string; // "sunny", "light rain"
  high: number; // °C
  rain: number; // chance of rain, %
  wet: boolean;
  sunset: string; // HH:MM there, or ''
}

const cache = new Map<string, { at: number; days: DayWeather[] }>();

function describe(code: number): { icon: string; label: string; wet: boolean } {
  if (code === 0) return { icon: '☀️', label: 'sunny', wet: false };
  if (code <= 2) return { icon: '🌤️', label: 'mostly sunny', wet: false };
  if (code === 3) return { icon: '☁️', label: 'cloudy', wet: false };
  if (code <= 48) return { icon: '🌫️', label: 'foggy', wet: false };
  if (code <= 57) return { icon: '🌦️', label: 'drizzle', wet: true };
  if (code <= 67) return { icon: '🌧️', label: 'rain', wet: true };
  if (code <= 77) return { icon: '🌨️', label: 'snow', wet: true };
  if (code <= 82) return { icon: '🌧️', label: 'showers', wet: true };
  return { icon: '⛈️', label: 'storms', wet: true };
}

/** Weather for each day from `start` for `days` days. Days too far ahead are left out. */
export async function forecast(lat: number, lng: number, start: string, days: number): Promise<DayWeather[]> {
  const first = parseDate(start);
  const today = addDays(new Date(), 0);
  const lastAvailable = addDays(today, 15);
  const from = first < today ? today : first;
  const to = addDays(first, days - 1);
  if (from > lastAvailable || to < today) return [];
  const end = to > lastAvailable ? lastAvailable : to;

  const key = `${lat.toFixed(2)},${lng.toFixed(2)},${isoDate(from)},${isoDate(end)}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < 30 * 60_000) return hit.days;

  const url =
    'https://api.open-meteo.com/v1/forecast' +
    `?latitude=${lat}&longitude=${lng}&daily=weather_code,temperature_2m_max,precipitation_probability_max,sunset` +
    `&timezone=auto&start_date=${isoDate(from)}&end_date=${isoDate(end)}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10_000);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) return [];
    const data = (await res.json()) as {
      daily?: { time: string[]; weather_code: number[]; temperature_2m_max: number[]; precipitation_probability_max: (number | null)[]; sunset?: string[] };
    };
    const d = data.daily;
    if (!d) return [];
    const out = d.time.map((date, i) => {
      const w = describe(d.weather_code[i] ?? 0);
      const rain = d.precipitation_probability_max[i] ?? 0;
      return { date, icon: w.icon, label: w.label, high: Math.round(d.temperature_2m_max[i] ?? 0), rain, wet: w.wet || rain >= 60, sunset: (d.sunset?.[i] ?? '').slice(11, 16) };
    });
    cache.set(key, { at: Date.now(), days: out });
    return out;
  } catch {
    return []; // weather is a nice extra; never block the screen on it
  } finally {
    clearTimeout(timer);
  }
}

let nowCache: { key: string; at: number; temps: Record<string, number> } | null = null;

/** The temperature right now (°C) in several places, in one request. Empty when it can't be read. */
export async function tempsNow(places: { slug: string; lat: number; lng: number }[]): Promise<Record<string, number>> {
  if (!places.length) return {};
  const key = places.map((p) => p.slug).join(',');
  if (nowCache && nowCache.key === key && Date.now() - nowCache.at < 30 * 60_000) return nowCache.temps;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10_000);
  try {
    const res = await fetch(
      `https://api.open-meteo.com/v1/forecast?latitude=${places.map((p) => p.lat).join(',')}&longitude=${places.map((p) => p.lng).join(',')}&current=temperature_2m`,
      { signal: controller.signal },
    );
    if (!res.ok) return {};
    const body = (await res.json()) as unknown;
    // One place comes back as an object, several as a list in the same order.
    const list = (Array.isArray(body) ? body : [body]) as { current?: { temperature_2m?: number } }[];
    const temps: Record<string, number> = {};
    places.forEach((p, i) => {
      const t = list[i]?.current?.temperature_2m;
      if (typeof t === 'number') temps[p.slug] = Math.round(t);
    });
    nowCache = { key, at: Date.now(), temps };
    return temps;
  } catch {
    return {};
  } finally {
    clearTimeout(timer);
  }
}

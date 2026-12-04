// Prayer times worked out on the phone (Muslim World League angles: Fajr 18°, Isha 17°; Asr by shadow length 1).
// Based on the well-known PrayTimes.org method. Good to a few minutes; mosques may differ slightly.

const rad = (d: number) => (d * Math.PI) / 180;
const deg = (r: number) => (r * 180) / Math.PI;
const fix = (a: number, b: number) => {
  const x = a - b * Math.floor(a / b);
  return x < 0 ? x + b : x;
};
const sin = (d: number) => Math.sin(rad(d));
const cos = (d: number) => Math.cos(rad(d));
const tan = (d: number) => Math.tan(rad(d));
const arcsin = (x: number) => deg(Math.asin(x));
const arccos = (x: number) => deg(Math.acos(Math.max(-1, Math.min(1, x))));
const arctan2 = (y: number, x: number) => deg(Math.atan2(y, x));
const arccot = (x: number) => deg(Math.atan(1 / x));

function julian(y: number, m: number, d: number): number {
  if (m <= 2) {
    y -= 1;
    m += 12;
  }
  const a = Math.floor(y / 100);
  const b = 2 - a + Math.floor(a / 4);
  return Math.floor(365.25 * (y + 4716)) + Math.floor(30.6001 * (m + 1)) + d + b - 1524.5;
}

function sun(jd: number): { decl: number; eqt: number } {
  const D = jd - 2451545.0;
  const g = fix(357.529 + 0.98560028 * D, 360);
  const q = fix(280.459 + 0.98564736 * D, 360);
  const L = fix(q + 1.915 * sin(g) + 0.02 * sin(2 * g), 360);
  const e = 23.439 - 0.00000036 * D;
  const ra = fix(arctan2(cos(e) * sin(L), cos(L)) / 15, 24);
  return { decl: arcsin(sin(e) * sin(L)), eqt: q / 15 - ra };
}

export interface PrayerTime {
  name: string;
  time: string; // HH:MM, local time at the place
  minutes: number;
}

/** Today's prayer times at a place. `utcOffset` is the place's hours ahead of UTC. */
export function prayerTimes(lat: number, lng: number, utcOffset: number, date = new Date()): PrayerTime[] {
  const jd = julian(date.getFullYear(), date.getMonth() + 1, date.getDate()) - lng / (15 * 24);
  const midDay = (t: number) => fix(12 - sun(jd + t).eqt, 24);
  const angleTime = (angle: number, t: number, before: boolean) => {
    const { decl } = sun(jd + t);
    const noon = midDay(t);
    const T = arccos((-sin(angle) - sin(decl) * sin(lat)) / (cos(decl) * cos(lat))) / 15;
    return noon + (before ? -T : T);
  };
  const asr = (factor: number, t: number) => {
    const { decl } = sun(jd + t);
    return angleTime(-arccot(factor + tan(Math.abs(lat - decl))), t, false);
  };
  const raw: [string, number][] = [
    ['Fajr', angleTime(18, 5 / 24, true)],
    ['Sunrise', angleTime(0.833, 6 / 24, true)],
    ['Dhuhr', midDay(12 / 24) + 2 / 60],
    ['Asr', asr(1, 13 / 24)],
    ['Maghrib', angleTime(0.833, 18 / 24, false) + 1 / 60],
    ['Isha', angleTime(17, 18 / 24, false)],
  ];
  return raw.map(([name, h]) => {
    const local = fix(h + utcOffset - lng / 15, 24);
    const minutes = Math.round(local * 60) % (24 * 60);
    return { name, minutes, time: `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}` };
  });
}

/** The next prayer after the given local time at the place (minutes since midnight). */
export function nextPrayer(times: PrayerTime[], nowMinutes: number): PrayerTime | undefined {
  return times.filter((t) => t.name !== 'Sunrise').find((t) => t.minutes > nowMinutes);
}

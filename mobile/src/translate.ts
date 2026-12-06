// Translating chat messages between a guest and a business. Needs internet; results are kept in memory.

const NAMES: Record<string, string> = {
  en: 'English',
  sw: 'Kiswahili',
  ja: 'Japanese',
  pt: 'Portuguese',
  fr: 'French',
  de: 'German',
  es: 'Spanish',
  it: 'Italian',
  ar: 'Arabic',
  zh: 'Chinese',
  ko: 'Korean',
  ru: 'Russian',
  hi: 'Hindi',
  tr: 'Turkish',
  nl: 'Dutch',
};

export const langName = (code: string) => NAMES[code] ?? code.toUpperCase();

/** The phone's language as a two-letter code, e.g. 'en'. */
export function deviceLang(): string {
  try {
    const locale = Intl.DateTimeFormat().resolvedOptions().locale ?? 'en';
    const code = locale.slice(0, 2).toLowerCase();
    return /^[a-z]{2}$/.test(code) ? code : 'en';
  } catch {
    return 'en';
  }
}

const memo = new Map<string, string>();

export async function translateText(text: string, from: string, to: string): Promise<string> {
  if (from === to) return text;
  const key = `${from}|${to}|${text}`;
  const hit = memo.get(key);
  if (hit) return hit;
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 8000);
  try {
    const res = await fetch(`https://api.mymemory.translated.net/get?q=${encodeURIComponent(text)}&langpair=${from}|${to}`, {
      signal: ctl.signal,
    });
    const data = (await res.json()) as { responseStatus?: number; responseData?: { translatedText?: string } };
    const out = data.responseData?.translatedText?.trim();
    if (!res.ok || !out || (data.responseStatus && data.responseStatus !== 200)) throw new Error('no result');
    memo.set(key, out);
    return out;
  } finally {
    clearTimeout(timer);
  }
}

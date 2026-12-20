// Phrasebook built into the app, so it works with no internet.
import { MORE_BOOKS } from './phrasebooks';

export type LangCode =
  | 'sw' | 'ja' | 'pt' | 'ar' | 'fr' | 'es' | 'it' | 'de' | 'el' | 'tr' | 'is' | 'th' | 'vi' | 'id' | 'zh' | 'hi' | 'ko' | 'ru' | 'ka' | 'sq' | 'rw';
export type PhraseCat = 'basics' | 'taxi' | 'directions' | 'food' | 'shopping' | 'emergency';

export interface Phrase {
  en: string;
  text: string;
  /** How to say it, for scripts that are hard to read. */
  say?: string;
}

interface LangInfo {
  name: string;
  /** The language's own name for itself. */
  native: string;
  /** Voice for reading aloud. */
  speech: string;
  /** Code for online translation of typed sentences. */
  mt: string;
  /** Romoa destinations where it's spoken. */
  places: string[];
  /** Countries (ISO codes) where it's the main language, to follow the traveller. */
  countries: string[];
  for: string;
}

export const LANGS: Record<LangCode, LangInfo> = {
  sw: { name: 'Kiswahili', native: 'Kiswahili', speech: 'sw', mt: 'sw', places: ['mombasa', 'zanzibar', 'maasai-mara', 'diani-beach'], countries: ['KE', 'TZ', 'UG'], for: 'Kenya, Tanzania & Zanzibar' },
  ja: { name: 'Japanese', native: '日本語', speech: 'ja-JP', mt: 'ja', places: ['kyoto', 'okinawa'], countries: ['JP'], for: 'Kyoto & Okinawa' },
  pt: { name: 'Portuguese', native: 'Português', speech: 'pt-PT', mt: 'pt-PT', places: ['lisbon', 'madeira', 'rio-de-janeiro'], countries: ['PT', 'BR', 'AO', 'MZ', 'CV'], for: 'Madeira & Rio' },
  ar: { name: 'Arabic', native: 'العربية', speech: 'ar-SA', mt: 'ar', places: ['marrakech', 'cairo-and-giza', 'dubai'], countries: ['MA', 'EG', 'AE', 'SA', 'QA', 'KW', 'BH', 'OM', 'JO', 'LB', 'DZ', 'TN', 'LY', 'IQ', 'SD', 'YE', 'SY', 'PS'], for: 'Marrakech, Cairo & Dubai' },
  fr: { name: 'French', native: 'Français', speech: 'fr-FR', mt: 'fr', places: [], countries: ['FR', 'BE', 'LU', 'MC', 'SN', 'CI', 'CM', 'ML', 'BF', 'NE', 'TG', 'BJ', 'GA', 'CG', 'CD', 'MG', 'HT'], for: 'France & French-speaking Africa' },
  es: { name: 'Spanish', native: 'Español', speech: 'es-ES', mt: 'es', places: ['oaxaca', 'cusco-and-machu-picchu', 'bariloche'], countries: ['ES', 'MX', 'AR', 'PE', 'CO', 'CL', 'VE', 'EC', 'GT', 'CU', 'BO', 'DO', 'HN', 'PY', 'SV', 'NI', 'CR', 'PA', 'UY', 'PR'], for: 'Oaxaca, Cusco & Bariloche' },
  it: { name: 'Italian', native: 'Italiano', speech: 'it-IT', mt: 'it', places: ['sardinia'], countries: ['IT', 'SM', 'VA'], for: 'Sardinia' },
  de: { name: 'German', native: 'Deutsch', speech: 'de-DE', mt: 'de', places: [], countries: ['DE', 'AT', 'CH', 'LI'], for: 'Germany, Austria & Switzerland' },
  el: { name: 'Greek', native: 'Ελληνικά', speech: 'el-GR', mt: 'el', places: ['santorini'], countries: ['GR', 'CY'], for: 'Santorini' },
  tr: { name: 'Turkish', native: 'Türkçe', speech: 'tr-TR', mt: 'tr', places: ['istanbul'], countries: ['TR'], for: 'Istanbul' },
  is: { name: 'Icelandic', native: 'Íslenska', speech: 'is-IS', mt: 'is', places: ['reykjavik-and-the-south-coast'], countries: ['IS'], for: 'Iceland' },
  th: { name: 'Thai', native: 'ไทย', speech: 'th-TH', mt: 'th', places: ['bangkok'], countries: ['TH'], for: 'Bangkok' },
  vi: { name: 'Vietnamese', native: 'Tiếng Việt', speech: 'vi-VN', mt: 'vi', places: ['phu-quoc'], countries: ['VN'], for: 'Phu Quoc' },
  id: { name: 'Indonesian', native: 'Bahasa Indonesia', speech: 'id-ID', mt: 'id', places: ['bali'], countries: ['ID'], for: 'Bali' },
  zh: { name: 'Chinese', native: '中文', speech: 'zh-CN', mt: 'zh-CN', places: [], countries: ['CN', 'TW', 'HK', 'MO', 'SG'], for: 'China, Taiwan & Singapore' },
  hi: { name: 'Hindi', native: 'हिन्दी', speech: 'hi-IN', mt: 'hi', places: [], countries: ['IN'], for: 'India' },
  ko: { name: 'Korean', native: '한국어', speech: 'ko-KR', mt: 'ko', places: [], countries: ['KR'], for: 'South Korea' },
  ru: { name: 'Russian', native: 'Русский', speech: 'ru-RU', mt: 'ru', places: [], countries: ['RU', 'BY', 'KZ', 'KG'], for: 'Russia & Central Asia' },
  ka: { name: 'Georgian', native: 'ქართული', speech: 'ka-GE', mt: 'ka', places: ['tbilisi'], countries: ['GE'], for: 'Tbilisi' },
  sq: { name: 'Albanian', native: 'Shqip', speech: 'sq-AL', mt: 'sq', places: ['albanian-riviera'], countries: ['AL', 'XK'], for: 'Albanian Riviera' },
  rw: { name: 'Kinyarwanda', native: 'Ikinyarwanda', speech: 'rw', mt: 'rw', places: ['kigali-and-volcanoes'], countries: ['RW'], for: 'Rwanda' },
};

/** The phrasebook for a destination, or undefined where the local language is English. */
export const langForPlace = (slug: string | null | undefined): LangCode | undefined =>
  (Object.keys(LANGS) as LangCode[]).find((k) => slug && LANGS[k].places.includes(slug));
/** The phrasebook for a country (ISO code). */
export const langForCountry = (code: string | null | undefined): LangCode | undefined =>
  (Object.keys(LANGS) as LangCode[]).find((k) => code && LANGS[k].countries.includes(code.toUpperCase()));
export const langFor = (slug: string | null | undefined): LangCode => langForPlace(slug) ?? 'sw';

export const CATS: { key: PhraseCat; label: string }[] = [
  { key: 'basics', label: 'Basics' },
  { key: 'taxi', label: 'Taxi' },
  { key: 'directions', label: 'Directions' },
  { key: 'food', label: 'Food & halal' },
  { key: 'shopping', label: 'Shopping' },
  { key: 'emergency', label: 'Emergency' },
];

type Book = Partial<Record<PhraseCat, Phrase[]>>;

const FIRST: Record<'sw' | 'ja' | 'pt', Book> = {
  sw: {
    basics: [
      { en: 'Hello', text: 'Habari / Jambo' },
      { en: 'Thank you', text: 'Asante' },
      { en: 'Please', text: 'Tafadhali' },
      { en: 'Yes / No', text: 'Ndiyo / Hapana' },
      { en: 'Excuse me / Sorry', text: 'Samahani' },
      { en: "I don't understand", text: 'Sielewi' },
    ],
    taxi: [
      { en: 'Take me to this address', text: 'Nipeleke kwenye anwani hii' },
      { en: 'Stop here', text: 'Simama hapa' },
      { en: 'Slowly, please', text: 'Pole pole, tafadhali' },
      { en: 'How much to go there?', text: 'Ni bei gani kwenda huko?' },
    ],
    directions: [
      { en: 'Where is the toilet?', text: 'Choo kiko wapi?' },
      { en: 'Where is the hotel?', text: 'Hoteli iko wapi?' },
      { en: 'Left / Right', text: 'Kushoto / Kulia' },
      { en: 'Straight ahead', text: 'Moja kwa moja' },
    ],
    food: [
      { en: 'Is this halal?', text: 'Hiki ni halali?' },
      { en: 'No pork, please', text: 'Bila nguruwe, tafadhali' },
      { en: 'Water, please', text: 'Maji, tafadhali' },
      { en: 'The bill, please', text: 'Naomba bili' },
    ],
    shopping: [
      { en: 'How much is it?', text: 'Ni bei gani?' },
      { en: 'Too expensive', text: 'Ni ghali sana' },
      { en: 'Can you lower the price?', text: 'Unaweza kupunguza bei?' },
    ],
    emergency: [
      { en: 'Help!', text: 'Msaada!' },
      { en: 'Call the police', text: 'Ita polisi' },
      { en: 'I need a doctor', text: 'Nahitaji daktari' },
      { en: 'Where is the hospital?', text: 'Hospitali iko wapi?' },
    ],
  },
  ja: {
    basics: [
      { en: 'Hello', text: 'こんにちは', say: 'konnichiwa' },
      { en: 'Thank you', text: 'ありがとうございます', say: 'arigatō gozaimasu' },
      { en: 'Please', text: 'お願いします', say: 'onegai shimasu' },
      { en: 'Yes / No', text: 'はい / いいえ', say: 'hai / iie' },
      { en: 'Excuse me / Sorry', text: 'すみません', say: 'sumimasen' },
      { en: "I don't understand", text: 'わかりません', say: 'wakarimasen' },
    ],
    taxi: [
      { en: 'Take me to this address', text: 'この住所までお願いします', say: 'kono jūsho made onegai shimasu' },
      { en: 'Stop here', text: 'ここで止めてください', say: 'koko de tomete kudasai' },
      { en: 'How much is it?', text: 'いくらですか', say: 'ikura desu ka' },
    ],
    directions: [
      { en: 'Where is the toilet?', text: 'トイレはどこですか', say: 'toire wa doko desu ka' },
      { en: 'Where is the hotel?', text: 'ホテルはどこですか', say: 'hoteru wa doko desu ka' },
      { en: 'Left / Right', text: '左 / 右', say: 'hidari / migi' },
      { en: 'Straight ahead', text: 'まっすぐ', say: 'massugu' },
    ],
    food: [
      { en: 'Is this halal?', text: 'これはハラールですか', say: 'kore wa harāru desu ka' },
      { en: 'No pork, please', text: '豚肉なしでお願いします', say: 'butaniku nashi de onegai shimasu' },
      { en: 'Water, please', text: '水をください', say: 'mizu o kudasai' },
      { en: 'The bill, please', text: 'お会計お願いします', say: 'okaikei onegai shimasu' },
    ],
    shopping: [
      { en: 'How much is it?', text: 'いくらですか', say: 'ikura desu ka' },
      { en: 'Can I pay by card?', text: 'カードで払えますか', say: 'kādo de haraemasu ka' },
    ],
    emergency: [
      { en: 'Help!', text: '助けて！', say: 'tasukete!' },
      { en: 'Call the police', text: '警察を呼んでください', say: 'keisatsu o yonde kudasai' },
      { en: 'I need a doctor', text: '医者が必要です', say: 'isha ga hitsuyō desu' },
      { en: 'Where is the hospital?', text: '病院はどこですか', say: 'byōin wa doko desu ka' },
    ],
  },
  pt: {
    basics: [
      { en: 'Hello', text: 'Olá' },
      { en: 'Thank you', text: 'Obrigado (man) / Obrigada (woman)' },
      { en: 'Please', text: 'Por favor' },
      { en: 'Yes / No', text: 'Sim / Não' },
      { en: 'Excuse me', text: 'Com licença' },
      { en: "I don't understand", text: 'Não percebo' },
    ],
    taxi: [
      { en: 'Take me to this address', text: 'Leve-me a esta morada, por favor' },
      { en: 'Stop here', text: 'Pare aqui, por favor' },
      { en: 'How much is it?', text: 'Quanto custa?' },
    ],
    directions: [
      { en: 'Where is the toilet?', text: 'Onde é a casa de banho?' },
      { en: 'Where is the hotel?', text: 'Onde fica o hotel?' },
      { en: 'Left / Right', text: 'Esquerda / Direita' },
      { en: 'Straight ahead', text: 'Sempre em frente' },
    ],
    food: [
      { en: 'Is this halal?', text: 'Isto é halal?' },
      { en: 'No pork, please', text: 'Sem carne de porco, por favor' },
      { en: 'Water, please', text: 'Água, por favor' },
      { en: 'The bill, please', text: 'A conta, por favor' },
    ],
    shopping: [
      { en: 'How much is it?', text: 'Quanto custa?' },
      { en: 'Too expensive', text: 'É muito caro' },
    ],
    emergency: [
      { en: 'Help!', text: 'Socorro!' },
      { en: 'Call the police', text: 'Chame a polícia' },
      { en: 'I need a doctor', text: 'Preciso de um médico' },
      { en: 'Where is the hospital?', text: 'Onde fica o hospital?' },
    ],
  },
};

export const BOOKS = { ...FIRST, ...MORE_BOOKS } as Record<LangCode, Book>;

export const allPhrases = (lang: LangCode): Phrase[] => Object.values(BOOKS[lang] ?? {}).flat() as Phrase[];

/** A phrase from the book that matches what was typed, in either direction. */
export function findPhrase(lang: LangCode, typed: string, fromEnglish: boolean): Phrase | undefined {
  const q = typed.trim().toLowerCase().replace(/[?!.,]+$/, '');
  if (!q) return undefined;
  const key = (p: Phrase) => (fromEnglish ? p.en : p.text).toLowerCase().replace(/[?!.,！]+$/, '');
  const list = allPhrases(lang);
  return list.find((p) => key(p) === q) ?? list.find((p) => key(p).includes(q) && q.length >= 3);
}

import { Ionicons } from '@expo/vector-icons';
import * as Speech from 'expo-speech';
import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { readCache, writeCache } from '../src/cache';
import { Tag } from '../src/kit';
import { useHere } from '../src/here';
import { BOOKS, CATS, LANGS, type LangCode, type Phrase, type PhraseCat, findPhrase, langForCountry, langForPlace } from '../src/phrases';
import { countryByCode } from '../src/world';
import { useTrips } from '../src/trips';
import { C, Card, Chip, FadeIn, H1, type IconName, PressableScale, RoundButton, Screen, T, haptic, smooth, useToast } from '../src/ui';

interface Result {
  from: string;
  to: string;
  say?: string;
  offline: boolean;
}
interface SavedPhrase extends Phrase {
  lang: LangCode;
}

const SAVED = 'phrases-saved';

/** Online translation for sentences that aren't in the phrasebook. Free, no account, needs internet. */
async function translateOnline(text: string, from: string, to: string): Promise<string> {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 8000);
  try {
    const res = await fetch(`https://api.mymemory.translated.net/get?q=${encodeURIComponent(text)}&langpair=${from}|${to}`, {
      signal: ctl.signal,
    });
    const data = (await res.json()) as { responseStatus?: number; responseData?: { translatedText?: string } };
    const out = data.responseData?.translatedText?.trim();
    if (!res.ok || !out || (data.responseStatus && data.responseStatus !== 200)) throw new Error('no result');
    return out;
  } finally {
    clearTimeout(timer);
  }
}

export default function Translate() {
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const { current } = useTrips();
  // Follow the traveller: the language of the country they're in, else of their trip.
  const { here } = useHere();
  const hereLang = langForCountry(here?.country);
  const tripLang = langForPlace(current?.destination.slug);
  const [lang, setLang] = useState<LangCode>(() => tripLang ?? 'sw');
  const [chosen, setChosen] = useState(false);
  useEffect(() => {
    if (!chosen && hereLang) setLang(hereLang);
  }, [hereLang]); // eslint-disable-line react-hooks/exhaustive-deps
  const langOrder = useMemo(() => {
    const all = (Object.keys(LANGS) as LangCode[]).sort((a, b) => LANGS[a].name.localeCompare(LANGS[b].name));
    const first = [hereLang, tripLang].filter((x, i, a): x is LangCode => !!x && a.indexOf(x) === i);
    return [...first, ...all.filter((k) => !first.includes(k))];
  }, [hereLang, tripLang]);
  const [fromEnglish, setFromEnglish] = useState(true);
  const [text, setText] = useState('');
  const [result, setResult] = useState<Result | null>(null);
  const [busy, setBusy] = useState(false);
  const [cat, setCat] = useState<PhraseCat | 'saved'>('basics');
  const [saved, setSaved] = useState<SavedPhrase[]>([]);
  const [big, setBig] = useState(false);

  useEffect(() => {
    readCache<SavedPhrase[]>(SAVED).then((c) => c && setSaved(c.data));
  }, []);
  useEffect(() => () => void Speech.stop(), []);

  const info = LANGS[lang];
  const left = fromEnglish ? 'English' : info.name;
  const right = fromEnglish ? info.name : 'English';

  const pick = (p: Phrase) => {
    smooth();
    setText(fromEnglish ? p.en : p.text);
    setResult({ from: fromEnglish ? p.en : p.text, to: fromEnglish ? p.text : p.en, say: fromEnglish ? p.say : undefined, offline: true });
  };

  const go = async () => {
    const q = text.trim();
    if (!q) return;
    const hit = findPhrase(lang, q, fromEnglish);
    if (hit) {
      pick(hit);
      return;
    }
    setBusy(true);
    try {
      const code = LANGS[lang].mt;
      const out = await translateOnline(q, fromEnglish ? 'en' : code, fromEnglish ? code : 'en');
      smooth();
      setResult({ from: q, to: out, offline: false });
    } catch {
      toast('No internet. Typed sentences need a connection; the phrases below work offline.', 'info');
    } finally {
      setBusy(false);
    }
  };

  const listen = (r: Result) => {
    Speech.stop();
    Speech.speak(r.to, { language: fromEnglish ? info.speech : 'en-US', rate: 0.9 });
  };

  const isSaved = (r: Result) => saved.some((s) => s.lang === lang && (s.text === r.to || s.text === r.from));
  const toggleSave = (r: Result) => {
    const phrase: SavedPhrase = fromEnglish ? { en: r.from, text: r.to, say: r.say, lang } : { en: r.to, text: r.from, lang };
    const next = isSaved(r) ? saved.filter((s) => !(s.lang === lang && s.text === phrase.text)) : [phrase, ...saved].slice(0, 60);
    haptic.firm();
    smooth();
    setSaved(next);
    writeCache(SAVED, next);
    toast(isSaved(r) ? 'Removed from saved' : 'Saved, works offline');
  };

  const list: Phrase[] = useMemo(
    () => (cat === 'saved' ? saved.filter((s) => s.lang === lang) : (BOOKS[lang]?.[cat] ?? [])),
    [cat, saved, lang],
  );

  return (
    <View style={{ flex: 1, backgroundColor: C.page }}>
      <Screen background={C.page} bottomSpace={40}>
        <View style={styles.pad}>
          <FadeIn style={{ gap: 14 }}>
            <RoundButton icon="chevron-back" label="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
            <H1>Translate</H1>
            <T color={C.muted} style={{ marginTop: -10 }}>
              Phrases work offline · {info.for}
            </T>
          </FadeIn>

          <FadeIn index={1}>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.bleed} contentContainerStyle={styles.chips}>
              {langOrder.map((k) => (
                <Chip
                  key={k}
                  label={k === hereLang ? `📍 ${LANGS[k].name}` : LANGS[k].name}
                  on={k === lang}
                  tone="blue"
                  onPress={() => {
                    smooth();
                    setChosen(true);
                    setLang(k);
                    setResult(null);
                    if (cat !== 'saved' && !BOOKS[k]?.[cat]?.length) setCat('basics');
                  }}
                />
              ))}
            </ScrollView>
            {hereLang && here?.country ? (
              <T size={12} color={C.muted} style={{ marginTop: 6 }}>
                📍 You're in {countryByCode(here.country)?.name ?? here.country}, where people speak {LANGS[hereLang].name} ({LANGS[hereLang].native}).
              </T>
            ) : null}
          </FadeIn>

          <FadeIn index={2}>
            <Card style={styles.box}>
              <View style={styles.pair}>
                <T weight="700">{left}</T>
                <PressableScale
                  accessibilityLabel="Swap languages"
                  onPress={() => {
                    haptic.select();
                    smooth();
                    setFromEnglish((v) => !v);
                    if (result) setText(result.to);
                    setResult(null);
                  }}
                  style={styles.swap}
                >
                  <Ionicons name="swap-horizontal" size={18} color={C.primary} />
                </PressableScale>
                <T weight="700">{right}</T>
              </View>
              <TextInput
                value={text}
                onChangeText={(v) => {
                  setText(v);
                  if (result) setResult(null);
                }}
                onSubmitEditing={go}
                placeholder={fromEnglish ? 'Type in English…' : `Type in ${info.name}…`}
                placeholderTextColor={C.slate}
                style={styles.input}
                multiline
                blurOnSubmit
                returnKeyType="go"
              />
              <PressableScale onPress={go} disabled={busy || !text.trim()} style={[styles.go, !text.trim() && { opacity: 0.5 }]}>
                <T weight="700" color={C.white}>
                  {busy ? 'Translating…' : 'Translate'}
                </T>
              </PressableScale>
            </Card>
          </FadeIn>

          {result ? (
            <FadeIn>
              <Card style={[styles.box, { backgroundColor: C.primary }]}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <T size={13} weight="700" color="#BFDBFE">
                    {right}
                  </T>
                  <Tag label={result.offline ? 'Offline' : 'Online'} bg="rgba(255,255,255,0.18)" ink={C.white} />
                </View>
                <T size={24} weight="700" color={C.white} style={{ lineHeight: 32 }}>
                  {result.to}
                </T>
                {result.say ? (
                  <T color="#DBEAFE" style={{ fontStyle: 'italic' }}>
                    {result.say}
                  </T>
                ) : null}
                <View style={styles.actions}>
                  <Action icon="volume-high" label="Listen" onPress={() => listen(result)} />
                  <Action icon="expand" label="Show big" onPress={() => setBig(true)} />
                  <Action icon={isSaved(result) ? 'bookmark' : 'bookmark-outline'} label={isSaved(result) ? 'Saved' : 'Save'} onPress={() => toggleSave(result)} />
                </View>
              </Card>
            </FadeIn>
          ) : null}

          <FadeIn index={3} style={{ gap: 12 }}>
            <T size={18} weight="700">
              Phrasebook
            </T>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.bleed} contentContainerStyle={styles.chips}>
              <Chip label={`Saved${saved.filter((s) => s.lang === lang).length ? ` · ${saved.filter((s) => s.lang === lang).length}` : ''}`} icon="bookmark" on={cat === 'saved'} onPress={() => { smooth(); setCat('saved'); }} small />
              {CATS.filter((c) => BOOKS[lang]?.[c.key]?.length).map((c) => (
                <Chip key={c.key} label={c.label} on={cat === c.key} onPress={() => { smooth(); setCat(c.key); }} small />
              ))}
            </ScrollView>
            <Card style={{ paddingVertical: 4 }}>
              {list.length === 0 ? (
                <T color={C.muted} style={{ padding: 16 }}>
                  Nothing saved yet. Tap Save on a translation to keep it here, even offline.
                </T>
              ) : (
                list.map((p, i) => (
                  <Pressable key={`${p.en}-${i}`} onPress={() => pick(p)} style={[styles.phrase, i > 0 && styles.divider]} accessibilityRole="button">
                    <View style={{ flex: 1, gap: 2 }}>
                      <T size={13} color={C.faint}>
                        {p.en}
                      </T>
                      <T weight="700">{p.text}</T>
                      {p.say ? (
                        <T size={13} color={C.muted} style={{ fontStyle: 'italic' }}>
                          {p.say}
                        </T>
                      ) : null}
                    </View>
                    <PressableScale
                      accessibilityLabel={`Listen to ${p.en}`}
                      onPress={() => {
                        Speech.stop();
                        Speech.speak(p.text.split(' / ')[0].replace(/\s*\(.*?\)/g, ''), { language: info.speech, rate: 0.9 });
                      }}
                      style={styles.listen}
                    >
                      <Ionicons name="volume-medium" size={18} color={C.primary} />
                    </PressableScale>
                  </Pressable>
                ))
              )}
            </Card>
          </FadeIn>
        </View>
      </Screen>

      <Modal visible={big && !!result} animationType="fade" onRequestClose={() => setBig(false)} statusBarTranslucent>
        <Pressable style={[styles.big, { paddingTop: insets.top + 24, paddingBottom: insets.bottom + 24 }]} onPress={() => setBig(false)}>
          <T size={14} weight="700" color="#93C5FD">
            {right} · tap to close
          </T>
          <T size={44} weight="700" color={C.white} style={{ lineHeight: 54, textAlign: 'center' }}>
            {result?.to}
          </T>
          {result?.say ? (
            <T size={20} color="#BFDBFE" style={{ textAlign: 'center' }}>
              {result.say}
            </T>
          ) : null}
          <T size={16} color="#94A3B8" style={{ textAlign: 'center' }}>
            {result?.from}
          </T>
        </Pressable>
      </Modal>
    </View>
  );
}

function Action({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  return (
    <PressableScale onPress={onPress} outerStyle={{ flex: 1 }} style={styles.action} accessibilityRole="button" accessibilityLabel={label}>
      <Ionicons name={icon} size={17} color={C.white} />
      <T size={13} weight="700" color={C.white}>
        {label}
      </T>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  pad: { paddingHorizontal: 20, gap: 18 },
  bleed: { marginHorizontal: -20 },
  chips: { paddingHorizontal: 20, gap: 8 },
  box: { padding: 16, gap: 12 },
  pair: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  swap: { width: 38, height: 38, borderRadius: 19, backgroundColor: C.soft, alignItems: 'center', justifyContent: 'center' },
  input: { minHeight: 70, fontSize: 18, color: C.ink, textAlignVertical: 'top', backgroundColor: C.bg, borderRadius: 14, padding: 12 },
  go: { height: 48, borderRadius: 999, backgroundColor: C.primary, alignItems: 'center', justifyContent: 'center' },
  actions: { flexDirection: 'row', gap: 8, marginTop: 4 },
  action: { height: 40, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.16)', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  phrase: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 12 },
  divider: { borderTopWidth: 1, borderTopColor: C.line },
  listen: { width: 38, height: 38, borderRadius: 19, backgroundColor: C.soft, alignItems: 'center', justifyContent: 'center' },
  big: { flex: 1, backgroundColor: C.ink, alignItems: 'center', justifyContent: 'center', gap: 22, paddingHorizontal: 28 },
});

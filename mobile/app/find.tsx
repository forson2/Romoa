// "Find my place": answer four short questions and Romoa finds the destinations that fit.
// 1 Where · 2 What kind of place · 3 What to do · 4 What matters → results, best match first.
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Image, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { api, mediaUrl } from '../src/api';
import { useAuth } from '../src/auth';
import { useRates } from '../src/currency';
import { fitFor, fitTone } from '../src/fit';
import { EMPTY_FIND, type FindState, countWhere, familyTypes, flip, matchOf, passes, rankByPrefs } from '../src/finder';
import { gradientFor } from '../src/kit';
import { PREF_GROUPS, STEP_GROUPS, TYPE_FAMILIES, tagInfo } from '../src/tags';
import type { DestinationCard } from '../src/types';
import { C, Chip, ErrorState, FadeIn, PressableScale, RoundButton, Skeleton, T, haptic, smooth } from '../src/ui';
import { useAsync } from '../src/useAsync';
import { CONTINENTS, continentOf } from '../src/world';

const STEPS = ['Where do you want to go?', 'What kind of place?', 'What do you want to do?', 'What matters to you?'];
const HINTS = [
  'Pick a continent, then a country if you like. Or go anywhere.',
  'Pick one or more. Tap a type inside to be more exact.',
  'Pick anything you’d love to do there. Places must offer at least one.',
  'Pick what you care about. Places that match more come first.',
];
const DO_GROUP = STEP_GROUPS.find((g) => g.key === 'do');

export default function FindMyPlace() {
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const rates = useRates();
  const places = useAsync(() => api.destinations(), [user?.id]);
  const all = places.data ?? [];
  const [step, setStep] = useState(0);
  const [s, setS] = useState<FindState>(EMPTY_FIND);
  const [fullOnly, setFullOnly] = useState(false);
  const set = (patch: Partial<FindState>) => {
    smooth();
    setS((x) => ({ ...x, ...patch }));
  };

  const narrowed = useMemo(() => all.filter((d) => passes(d, s)), [all, s]);
  const results = useMemo(() => {
    const who = { interests: user?.interests ?? [], needs: user?.needs ?? [], budget: user?.budget ?? null };
    const byFit = [...narrowed].sort(
      (a, b) => fitFor(b, who, null, rates?.usd_per ?? null).score - fitFor(a, who, null, rates?.usd_per ?? null).score,
    );
    return rankByPrefs(byFit, s.prefs, fullOnly);
  }, [narrowed, s.prefs, fullOnly, user, rates]);
  const done = step >= STEPS.length;

  const continentCount = (c: string) => countWhere(all, { ...s, country: null }, 'where', (d) => continentOf(d.country) === c);
  const countries = useMemo(() => {
    const m = new Map<string, number>();
    for (const d of all) if (s.continent && continentOf(d.country) === s.continent && passes(d, s, 'where')) m.set(d.country, (m.get(d.country) ?? 0) + 1);
    return [...m.entries()].sort((a, b) => b[1] - a[1]);
  }, [all, s]);

  const next = () => {
    haptic.select();
    smooth();
    setStep((x) => x + 1);
  };
  const back = () => {
    smooth();
    if (step === 0) router.canGoBack() ? router.back() : router.replace('/explore');
    else setStep((x) => x - 1);
  };
  const restart = () => {
    smooth();
    setS(EMPTY_FIND);
    setFullOnly(false);
    setStep(0);
  };
  const pickedHere = [
    s.continent ? 1 : 0,
    s.families.length + s.types.length,
    s.dos.length,
    s.prefs.length,
  ][Math.min(step, 3)];

  return (
    <View style={{ flex: 1, backgroundColor: C.page }}>
      <View style={[styles.top, { paddingTop: insets.top + 10 }]}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <RoundButton icon="chevron-back" label="Back" onPress={back} />
          <T size={17} weight="700" style={{ flex: 1 }}>
            Find my place
          </T>
          {step > 0 || s !== EMPTY_FIND ? (
            <PressableScale onPress={restart} accessibilityRole="button" style={{ minHeight: 40, justifyContent: 'center', paddingHorizontal: 6 }}>
              <T size={14} weight="700" color={C.primary}>
                Start over
              </T>
            </PressableScale>
          ) : null}
        </View>
        <View style={styles.bar} accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 4, now: Math.min(step, 4) }}>
          {STEPS.map((_, i) => (
            <View key={i} style={[styles.barPart, i < step || done ? styles.barDone : i === step ? styles.barNow : null]} />
          ))}
        </View>
      </View>

      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: insets.bottom + 120, gap: 16 }} showsVerticalScrollIndicator={false}>
        {places.loading ? (
          <View style={{ gap: 12 }}>
            <Skeleton style={{ height: 40, width: '70%' }} />
            <Skeleton style={{ height: 120 }} />
            <Skeleton style={{ height: 120 }} />
          </View>
        ) : places.error ? (
          <ErrorState message={places.error.message} onRetry={() => places.reload()} />
        ) : !done ? (
          <FadeIn key={step} style={{ gap: 16 }}>
            <View style={{ gap: 4 }}>
              <T size={12} weight="700" color={C.primary} style={{ letterSpacing: 0.4 }}>
                STEP {step + 1} OF 4
              </T>
              <T size={26} weight="700" style={{ letterSpacing: -0.6, lineHeight: 32 }}>
                {STEPS[step]}
              </T>
              <T size={14} color={C.muted}>
                {HINTS[step]}
              </T>
            </View>

            {step === 0 ? (
              <>
                <View style={styles.grid}>
                  <BigOption emoji="🌍" label="Anywhere" sub={`${countWhere(all, { ...s, continent: null, country: null }, 'where', () => true)} places`} on={!s.continent} onPress={() => set({ continent: null, country: null })} />
                  {[...CONTINENTS, 'Other' as const].map((c) => {
                    const n = continentCount(c);
                    if (!n && s.continent !== c) return null;
                    return <BigOption key={c} emoji={CONTINENT_EMOJI[c] ?? '🧭'} label={c} sub={`${n} ${n === 1 ? 'place' : 'places'}`} on={s.continent === c} onPress={() => set({ continent: s.continent === c ? null : c, country: null })} />;
                  })}
                </View>
                {s.continent && countries.length > 1 ? (
                  <View style={{ gap: 8 }}>
                    <T size={14} weight="700">
                      Which country?
                    </T>
                    <View style={styles.wrap}>
                      <Chip tone="blue" label={`All of ${s.continent}`} on={!s.country} onPress={() => set({ country: null })} />
                      {countries.map(([name, n]) => (
                        <Chip key={name} tone="blue" label={`${name} · ${n}`} on={s.country === name} onPress={() => set({ country: s.country === name ? null : name })} />
                      ))}
                    </View>
                  </View>
                ) : null}
              </>
            ) : step === 1 ? (
              <>
                <View style={styles.grid}>
                  {TYPE_FAMILIES.map((fam) => {
                    const n = countWhere(all, s, 'type', (d) => fam.types.some((k) => (d.tags ?? []).includes(k)));
                    const on = s.families.includes(fam.key);
                    if (!n && !on) return null;
                    return (
                      <BigOption
                        key={fam.key}
                        emoji={fam.emoji}
                        label={fam.label}
                        sub={`${fam.sub} · ${n}`}
                        on={on}
                        onPress={() =>
                          set(on ? { families: s.families.filter((x) => x !== fam.key), types: s.types.filter((t) => !fam.types.includes(t)) } : { families: [...s.families, fam.key] })
                        }
                      />
                    );
                  })}
                </View>
                {s.families.length ? (
                  <View style={{ gap: 8 }}>
                    <T size={14} weight="700">
                      More exact? (optional)
                    </T>
                    <View style={styles.wrap}>
                      {familyTypes(s.families).map((k) => {
                        const n = countWhere(all, s, 'type', (d) => (d.tags ?? []).includes(k));
                        const on = s.types.includes(k);
                        if (!n && !on) return null;
                        const info = tagInfo(k);
                        return <Chip key={k} tone="blue" label={`${info?.emoji ?? ''} ${info?.label ?? k} · ${n}`} on={on} onPress={() => set({ types: flip(s.types, k) })} />;
                      })}
                    </View>
                  </View>
                ) : null}
              </>
            ) : step === 2 ? (
              <View style={styles.wrap}>
                {DO_GROUP?.items.map((it) => {
                  const n = countWhere(all, s, 'do', (d) => (d.tags ?? []).includes(it.key));
                  const on = s.dos.includes(it.key);
                  if (!n && !on) return null;
                  return <Chip key={it.key} label={`${it.emoji} ${it.label} · ${n}`} on={on} onPress={() => set({ dos: flip(s.dos, it.key) })} />;
                })}
              </View>
            ) : (
              <View style={{ gap: 18 }}>
                {PREF_GROUPS.map((grp) => {
                  const items = grp.items.filter((it) => s.prefs.includes(it.key) || narrowed.some((d) => (d.tags ?? []).includes(it.key)));
                  if (!items.length) return null;
                  return (
                    <View key={grp.key} style={{ gap: 8 }}>
                      <T size={14} weight="700">
                        {grp.label}
                      </T>
                      <View style={styles.wrap}>
                        {items.map((it) => (
                          <Chip key={it.key} small label={`${it.emoji} ${it.label}`} on={s.prefs.includes(it.key)} onPress={() => set({ prefs: flip(s.prefs, it.key) })} />
                        ))}
                      </View>
                    </View>
                  );
                })}
              </View>
            )}
          </FadeIn>
        ) : (
          <FadeIn style={{ gap: 14 }}>
            <View style={{ gap: 4 }}>
              <T size={26} weight="700" style={{ letterSpacing: -0.6, lineHeight: 32 }}>
                {results.length ? `${results.length} ${results.length === 1 ? 'place fits' : 'places fit'} you` : 'Nothing fits all of that'}
              </T>
              <T size={14} color={C.muted}>
                {results.length ? (s.prefs.length ? 'Best match first. Tap one to see everything about it.' : 'Tap one to see everything about it.') : 'Go back and pick fewer things, or start over.'}
              </T>
            </View>
            {s.prefs.length ? (
              <View style={styles.wrap}>
                <Chip small label="All matches" on={!fullOnly} onPress={() => { smooth(); setFullOnly(false); }} />
                <Chip small label="Only full matches" on={fullOnly} onPress={() => { smooth(); setFullOnly(true); }} />
              </View>
            ) : null}
            {results.map((d, i) => (
              <FadeIn key={d.slug} index={Math.min(i, 6)}>
                <ResultCard d={d} rank={i} prefs={s.prefs} fit={fitFor(d, { interests: user?.interests ?? [], needs: user?.needs ?? [], budget: user?.budget ?? null }, null, rates?.usd_per ?? null).score} />
              </FadeIn>
            ))}
          </FadeIn>
        )}
      </ScrollView>

      {!places.loading && !places.error ? (
        <View style={[styles.bottom, { paddingBottom: insets.bottom + 12 }]}>
          {!done ? (
            <>
              <View style={{ flex: 1 }} accessibilityLiveRegion="polite">
                <T size={16} weight="700">
                  {narrowed.length} {narrowed.length === 1 ? 'place' : 'places'}
                </T>
                <T size={12} color={C.muted}>
                  {pickedHere ? 'match so far' : 'Skip if it doesn’t matter'}
                </T>
              </View>
              <PressableScale onPress={next} accessibilityRole="button" style={styles.nextBtn}>
                <T size={16} weight="700" color={C.white}>
                  {step === 3 ? 'Show places' : pickedHere ? 'Next' : 'Skip'}
                </T>
                <Ionicons name="arrow-forward" size={18} color={C.white} />
              </PressableScale>
            </>
          ) : (
            <PressableScale onPress={() => setStep(3)} accessibilityRole="button" style={[styles.nextBtn, { flex: 1, backgroundColor: C.ink }]}>
              <Ionicons name="options-outline" size={18} color={C.white} />
              <T size={16} weight="700" color={C.white}>
                Change my answers
              </T>
            </PressableScale>
          )}
        </View>
      ) : null}
    </View>
  );
}

const CONTINENT_EMOJI: Record<string, string> = {
  Africa: '🌍', Europe: '🏰', Asia: '🏯', 'Middle East': '🕌', 'North America': '🗽', 'Central America & Caribbean': '🏝️', 'South America': '🦙', Oceania: '🦘',
};

function BigOption({ emoji, label, sub, on, onPress }: { emoji: string; label: string; sub: string; on: boolean; onPress: () => void }) {
  return (
    <PressableScale
      haptic="select"
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      accessibilityLabel={`${label}. ${sub}`}
      outerStyle={{ width: '48%', flexGrow: 1 }}
      style={[styles.big, on ? styles.bigOn : null]}
    >
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <T size={28}>{emoji}</T>
        {on ? <Ionicons name="checkmark-circle" size={22} color={C.white} /> : null}
      </View>
      <T size={15} weight="700" color={on ? C.white : C.ink}>
        {label}
      </T>
      <T size={12} color={on ? '#DBEAFE' : C.muted} lines={2}>
        {sub}
      </T>
    </PressableScale>
  );
}

function ResultCard({ d, rank, prefs, fit }: { d: DestinationCard; rank: number; prefs: string[]; fit: number }) {
  const m = matchOf(d, prefs);
  const tone = fitTone(fit);
  const total = prefs.length;
  // Why it came up: the place types and activities it has, then preferences.
  const why = (d.tags ?? []).filter((k) => tagInfo(k)?.group === 'type').slice(0, 3).map((k) => tagInfo(k)?.label).join(' · ');
  return (
    <PressableScale onPress={() => router.push(`/destination/${d.slug}`)} accessibilityRole="button" accessibilityLabel={`${d.name}, ${d.country}${total ? `. Matches ${m.have.length} of ${total}` : ''}`} style={styles.card}>
      <LinearGradient colors={gradientFor(d.slug, rank)} style={styles.thumb}>
        {d.cover_url ? <Image source={{ uri: mediaUrl(d.cover_url) }} style={StyleSheet.absoluteFill} accessibilityIgnoresInvertColors /> : null}
      </LinearGradient>
      <View style={{ flex: 1, gap: 4 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <T size={16} weight="700" style={{ flex: 1 }} lines={1}>
            {d.name}
          </T>
          <View style={[styles.fit, { backgroundColor: tone.bg }]}>
            <T size={11} weight="700" color={tone.ink}>
              {fit}% fit
            </T>
          </View>
        </View>
        <T size={13} color={C.muted} lines={1}>
          {d.country}
          {why ? ` · ${why}` : ''}
        </T>
        {total ? (
          <T size={12} color={m.miss.length ? C.body : '#166534'} lines={2}>
            {m.miss.length ? `Matches ${m.have.length} of ${total}` : 'Matches everything'}
            {m.have.length ? ` · ✓ ${m.have.slice(0, 3).map((k) => tagInfo(k)?.label).join(', ')}` : ''}
            {m.miss.length ? ` · ✗ ${m.miss.slice(0, 2).map((k) => tagInfo(k)?.label).join(', ')}` : ''}
          </T>
        ) : null}
      </View>
      <Ionicons name="chevron-forward" size={18} color={C.slate} />
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  top: { paddingHorizontal: 20, paddingBottom: 12, gap: 12, backgroundColor: C.page },
  bar: { flexDirection: 'row', gap: 6 },
  barPart: { flex: 1, height: 5, borderRadius: 3, backgroundColor: C.line },
  barNow: { backgroundColor: '#93C5FD' },
  barDone: { backgroundColor: C.primary },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  big: { minHeight: 112, padding: 14, borderRadius: 20, backgroundColor: C.white, borderWidth: 1, borderColor: C.line, gap: 4 },
  bigOn: { backgroundColor: C.primary, borderColor: C.primary },
  bottom: { position: 'absolute', left: 0, right: 0, bottom: 0, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 20, paddingTop: 12, backgroundColor: C.white, borderTopWidth: 1, borderTopColor: C.line },
  nextBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 52, paddingHorizontal: 22, borderRadius: 16, backgroundColor: C.primary },
  card: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 20, backgroundColor: C.white, borderWidth: 1, borderColor: C.line },
  thumb: { width: 72, height: 72, borderRadius: 16, overflow: 'hidden' },
  fit: { paddingHorizontal: 7, paddingVertical: 2, borderRadius: 999 },
});

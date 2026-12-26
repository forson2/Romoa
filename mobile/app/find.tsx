// "Find my place": answer four short questions and Romoa finds the destinations that fit.
// 1 Where · 2 What kind of place · 3 What to do · 4 What matters → results, best match first.
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Image, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { api, mediaUrl } from '../src/api';
import { useAuth } from '../src/auth';
import { useRates } from '../src/currency';
import { fitFor } from '../src/fit';
import { EMPTY_FIND, type FindState, countWhere, familyTypes, flip, matchOf, passes, rankByPrefs } from '../src/finder';
import { money } from '../src/format';
import { PREF_GROUPS, STEP_GROUPS, TYPE_FAMILIES, tagInfo } from '../src/tags';
import type { DestinationCard } from '../src/types';
import { C, ErrorState, FadeIn, type IconName, PressableScale, RoundButton, Skeleton, T, haptic, smooth } from '../src/ui';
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
          <T size={15} weight="700" style={{ flex: 1, textAlign: 'center' }}>
            {done ? 'Your results' : `Step ${step + 1} of 4`}
          </T>
          <PressableScale onPress={restart} accessibilityRole="button" style={{ minHeight: 40, minWidth: 44, justifyContent: 'center', paddingHorizontal: 6, opacity: step > 0 || s !== EMPTY_FIND ? 1 : 0 }}>
            <T size={14} weight="700" color={C.primary}>
              Start over
            </T>
          </PressableScale>
        </View>
        <View style={styles.bar} accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 4, now: Math.min(step + 1, 4) }}>
          <View style={[styles.barFill, { width: `${(Math.min(step + 1, 4) / 4) * 100}%` }]} />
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
              <T size={26} weight="700" style={{ letterSpacing: -0.6, lineHeight: 32 }}>
                {STEPS[step]}
              </T>
              <T size={14} color={C.muted}>
                {HINTS[step]}
              </T>
            </View>

            {step === 0 ? (
              <>
                <View style={styles.rows}>
                  <RowOption icon="globe-outline" label="Anywhere" sub="Every place on Romoa" n={countWhere(all, { ...s, continent: null, country: null }, 'where', () => true)} on={!s.continent} onPress={() => set({ continent: null, country: null })} />
                  {[...CONTINENTS, 'Other' as const].map((c) => {
                    const n = continentCount(c);
                    if (!n && s.continent !== c) return null;
                    return <RowOption key={c} icon="location-outline" label={c} n={n} on={s.continent === c} onPress={() => set({ continent: s.continent === c ? null : c, country: null })} />;
                  })}
                </View>
                {s.continent && countries.length > 1 ? (
                  <View style={{ gap: 8 }}>
                    <T size={14} weight="700">
                      Which country?
                    </T>
                    <View style={styles.wrap}>
                      <Pick label={`All of ${s.continent}`} on={!s.country} onPress={() => set({ country: null })} />
                      {countries.map(([name, n]) => (
                        <Pick key={name} label={name} n={n} on={s.country === name} onPress={() => set({ country: s.country === name ? null : name })} />
                      ))}
                    </View>
                  </View>
                ) : null}
              </>
            ) : step === 1 ? (
              <>
                <View style={styles.rows}>
                  {TYPE_FAMILIES.map((fam) => {
                    const n = countWhere(all, s, 'type', (d) => fam.types.some((k) => (d.tags ?? []).includes(k)));
                    const on = s.families.includes(fam.key);
                    if (!n && !on) return null;
                    return (
                      <RowOption
                        key={fam.key}
                        icon={FAMILY_ICON[fam.key] ?? 'compass-outline'}
                        label={fam.label}
                        sub={fam.sub}
                        n={n}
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
                    <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' }}>
                      <T size={17} weight="700">
                        Narrow it down
                      </T>
                      <T size={12} color={C.faint}>
                        Optional
                      </T>
                    </View>
                    <View style={styles.wrap}>
                      {familyTypes(s.families).map((k) => {
                        const n = countWhere(all, s, 'type', (d) => (d.tags ?? []).includes(k));
                        const on = s.types.includes(k);
                        if (!n && !on) return null;
                        const info = tagInfo(k);
                        return <Pick key={k} label={info?.label ?? k} n={n} on={on} onPress={() => set({ types: flip(s.types, k) })} />;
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
                  return <Pick key={it.key} label={it.label} n={n} on={on} onPress={() => set({ dos: flip(s.dos, it.key) })} />;
                })}
              </View>
            ) : (
              <View style={{ gap: 18 }}>
                {PREF_GROUPS.map((grp) => {
                  const items = grp.items.filter((it) => s.prefs.includes(it.key) || narrowed.some((d) => (d.tags ?? []).includes(it.key)));
                  if (!items.length) return null;
                  return (
                    <View key={grp.key} style={{ gap: 8 }}>
                      <T size={11} weight="700" color={C.muted} style={{ letterSpacing: 1.2 }}>
                        {grp.label.toUpperCase()}
                      </T>
                      <View style={styles.wrap}>
                        {items.map((it) => (
                          <Pick key={it.key} label={it.label} on={s.prefs.includes(it.key)} onPress={() => set({ prefs: flip(s.prefs, it.key) })} />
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
                {s.prefs.map((k) => (
                  <View key={k} style={styles.prefTag}>
                    <T size={12} weight="600" color={C.body}>
                      {tagInfo(k)?.label ?? k}
                    </T>
                  </View>
                ))}
              </View>
            ) : null}
            {s.prefs.length ? (
              <View style={styles.tabs}>
                {(['All matches', 'Only full matches'] as const).map((l, i) => {
                  const on = fullOnly === (i === 1);
                  return (
                    <PressableScale key={l} outerStyle={{ flex: 1 }} onPress={() => { smooth(); setFullOnly(i === 1); }} accessibilityRole="tab" accessibilityState={{ selected: on }} style={[styles.tab, { borderBottomColor: on ? C.ink : 'transparent' }]}>
                      <T size={15} weight="700" color={on ? C.ink : C.muted}>
                        {l}
                      </T>
                    </PressableScale>
                  );
                })}
              </View>
            ) : null}
            {results.map((d, i) => {
              const fit = fitFor(d, { interests: user?.interests ?? [], needs: user?.needs ?? [], budget: user?.budget ?? null }, null, rates?.usd_per ?? null).score;
              return (
                <FadeIn key={d.slug} index={Math.min(i, 6)} style={i === 1 ? { gap: 10 } : undefined}>
                  {i === 1 ? (
                    <T size={11} weight="700" color={C.muted} style={{ letterSpacing: 1.2, marginTop: 6 }}>
                      MORE GOOD FITS
                    </T>
                  ) : null}
                  {i === 0 ? <BestCard d={d} prefs={s.prefs} fit={fit} /> : <ResultCard d={d} rank={i} prefs={s.prefs} fit={fit} />}
                </FadeIn>
              );
            })}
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
              <PressableScale onPress={next} accessibilityRole="button" style={[styles.nextBtn, !narrowed.length && { backgroundColor: '#94A3B8' }]}>
                <T size={16} weight="700" color={C.white}>
                  {step === 3 ? 'Show places' : pickedHere ? 'Next' : 'Skip'}
                </T>
                <Ionicons name="arrow-forward" size={18} color={C.white} />
              </PressableScale>
            </>
          ) : (
            <PressableScale outerStyle={{ flex: 1 }} onPress={() => setStep(3)} accessibilityRole="button" style={[styles.nextBtn, styles.changeBtn]}>
              <T size={16} weight="700">
                Change my answers
              </T>
            </PressableScale>
          )}
        </View>
      ) : null}
    </View>
  );
}

const FAMILY_ICON: Record<string, IconName> = { nature: 'leaf-outline', protected: 'paw-outline', heritage: 'library-outline', fun: 'happy-outline', urban: 'business-outline' };

/** A full-width choice: icon tile, name, what it covers, how many places, and a round check. */
function RowOption({ icon, label, sub, n, on, onPress }: { icon: IconName; label: string; sub?: string; n: number; on: boolean; onPress: () => void }) {
  return (
    <PressableScale
      haptic="select"
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      accessibilityLabel={`${label}. ${n} places`}
      style={[styles.row, on && styles.rowOn]}
    >
      <View style={[styles.rowIcon, { backgroundColor: on ? C.white : '#EEF4FF' }]}>
        <Ionicons name={icon} size={20} color={C.primary} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <T size={15} weight="700">
          {label}
        </T>
        {sub ? (
          <T size={12} color={C.muted} lines={1}>
            {sub}
          </T>
        ) : null}
      </View>
      <T size={13} weight="600" color={C.muted}>
        {n}
      </T>
      <View style={[styles.ring, on && { borderColor: C.primary, backgroundColor: C.primary }]}>{on ? <Ionicons name="checkmark" size={14} color={C.white} /> : null}</View>
    </PressableScale>
  );
}

/** A small choice chip: navy with a tick when chosen, with an optional count. */
function Pick({ label, n, on, onPress }: { label: string; n?: number; on: boolean; onPress: () => void }) {
  return (
    <PressableScale onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: on }} style={[styles.pick, on && styles.pickOn]}>
      {on ? <Ionicons name="checkmark" size={13} color={C.white} /> : null}
      <T size={13} weight="600" color={on ? C.white : C.ink}>
        {label}
      </T>
      {n != null ? (
        <T size={12} color={on ? '#CBD5E1' : C.faint}>
          {n}
        </T>
      ) : null}
    </PressableScale>
  );
}

function whyLine(d: DestinationCard) {
  return (d.tags ?? []).filter((k) => tagInfo(k)?.group === 'type').slice(0, 2).map((k) => tagInfo(k)?.label).join(' · ');
}

/** The best match: a big card with its photo. */
function BestCard({ d, prefs, fit }: { d: DestinationCard; prefs: string[]; fit: number }) {
  const m = matchOf(d, prefs);
  const why = whyLine(d);
  return (
    <PressableScale onPress={() => router.push(`/destination/${d.slug}`)} scaleTo={0.98} accessibilityRole="button" accessibilityLabel={`Best match: ${d.name}, ${fit}% fit`} style={styles.best}>
      <View style={styles.bestPhoto}>
        {d.cover_url ? <Image source={{ uri: mediaUrl(d.cover_url) }} style={StyleSheet.absoluteFill} accessibilityIgnoresInvertColors /> : null}
        <View style={styles.bestTag}>
          <T size={11} weight="700" color={C.white} style={{ letterSpacing: 1 }}>
            BEST MATCH
          </T>
        </View>
      </View>
      <View style={{ padding: 16, gap: 6 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
          <T size={20} weight="700" style={{ letterSpacing: -0.3, flex: 1 }} lines={1}>
            {d.name}
          </T>
          <T size={15} weight="700" color={C.primary}>
            {fit}% fit
          </T>
        </View>
        <T size={13} color={C.muted} lines={1}>
          {[d.country, why || null, d.from_price_cents != null && d.currency ? `From ${money(d.from_price_cents, d.currency)} a night` : null].filter(Boolean).join(' · ')}
        </T>
        {prefs.length ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Ionicons name={m.miss.length ? 'alert-circle-outline' : 'checkmark'} size={14} color={m.miss.length ? C.amberInk : C.green} />
            <T size={13} weight="600" color={m.miss.length ? C.amberInk : C.green}>
              {m.miss.length ? `${m.have.length} of ${prefs.length} of your needs` : `All ${prefs.length} of your needs`}
            </T>
          </View>
        ) : null}
      </View>
    </PressableScale>
  );
}

function ResultCard({ d, prefs, fit }: { d: DestinationCard; rank: number; prefs: string[]; fit: number }) {
  const m = matchOf(d, prefs);
  const total = prefs.length;
  const why = whyLine(d);
  const label = (ks: string[]) => ks.map((k) => tagInfo(k)?.label ?? k).join(', ');
  return (
    <PressableScale onPress={() => router.push(`/destination/${d.slug}`)} accessibilityRole="button" accessibilityLabel={`${d.name}, ${d.country}${total ? `. Matches ${m.have.length} of ${total}` : ''}`} style={styles.card}>
      <View style={styles.thumb}>{d.cover_url ? <Image source={{ uri: mediaUrl(d.cover_url) }} style={StyleSheet.absoluteFill} accessibilityIgnoresInvertColors /> : null}</View>
      <View style={{ flex: 1, gap: 3 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <T size={16} weight="700" style={{ flex: 1 }} lines={1}>
            {d.name}
          </T>
          <T size={14} weight="700" color={C.primary}>
            {fit}%
          </T>
        </View>
        <T size={12} color={C.muted} lines={1}>
          {d.country}
          {why ? ` · ${why}` : ''}
        </T>
        {total ? (
          <>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <Ionicons name="checkmark" size={13} color={C.green} />
              <T size={12} weight="600" color={C.green} lines={1} style={{ flex: 1 }}>
                {m.miss.length ? label(m.have.slice(0, 3)) : `All ${total} of your needs`}
              </T>
            </View>
            {m.miss.length ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                <Ionicons name="close" size={13} color={C.amberInk} />
                <T size={12} weight="600" color={C.amberInk} lines={1} style={{ flex: 1 }}>
                  No {label(m.miss.slice(0, 2)).toLowerCase()}
                </T>
              </View>
            ) : null}
          </>
        ) : null}
      </View>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  top: { paddingHorizontal: 20, paddingBottom: 12, gap: 12, backgroundColor: C.page },
  bar: { height: 5, borderRadius: 3, backgroundColor: C.line, overflow: 'hidden' },
  barFill: { height: '100%', borderRadius: 3, backgroundColor: C.primary },
  rows: { gap: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 16, backgroundColor: C.white, borderWidth: 1.5, borderColor: C.line },
  rowOn: { backgroundColor: '#EEF4FF', borderColor: C.primary },
  rowIcon: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  ring: { width: 24, height: 24, borderRadius: 12, borderWidth: 2, borderColor: '#CBD5E1', alignItems: 'center', justifyContent: 'center' },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  pick: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 36, paddingHorizontal: 12, borderRadius: 18, borderWidth: 1.5, borderColor: C.line, backgroundColor: C.white },
  pickOn: { backgroundColor: C.ink, borderColor: C.ink },
  prefTag: { height: 28, paddingHorizontal: 10, borderRadius: 14, backgroundColor: '#EEF2F7', justifyContent: 'center' },
  tabs: { flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: C.line },
  tab: { height: 44, alignItems: 'center', justifyContent: 'center', borderBottomWidth: 2.5, marginBottom: -1 },
  bottom: { position: 'absolute', left: 0, right: 0, bottom: 0, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 20, paddingTop: 12, backgroundColor: C.white, borderTopWidth: 1, borderTopColor: C.line },
  nextBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 52, paddingHorizontal: 24, borderRadius: 16, backgroundColor: C.ink },
  changeBtn: { width: '100%', backgroundColor: C.white, borderWidth: 1.5, borderColor: C.edge },
  best: { borderRadius: 20, backgroundColor: C.white, borderWidth: 1, borderColor: C.line, overflow: 'hidden' },
  bestPhoto: { height: 180, backgroundColor: '#DBEAFE', overflow: 'hidden' },
  bestTag: { position: 'absolute', top: 12, left: 12, height: 26, paddingHorizontal: 10, borderRadius: 13, backgroundColor: C.ink, justifyContent: 'center' },
  card: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 18, backgroundColor: C.white, borderWidth: 1, borderColor: C.line },
  thumb: { width: 72, height: 72, borderRadius: 14, overflow: 'hidden', backgroundColor: '#E0EAFB' },
});

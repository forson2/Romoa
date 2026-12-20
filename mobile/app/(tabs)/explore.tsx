import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Image, Modal, Pressable, RefreshControl, ScrollView, StyleSheet, Switch, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { api, mediaUrl } from '../../src/api';
import { useAuth } from '../../src/auth';
import { useRates } from '../../src/currency';
import { type Fit, MONTHS, fitFor, fitTone } from '../../src/fit';
import { money } from '../../src/format';
import { INTEREST, SectionHead, countLabel, gradientFor, shadowBlue, shadowCard, shadowSoft, soonLabel } from '../../src/kit';
import { familyTypes } from '../../src/finder';
import { PREF_GROUPS, STEP_GROUPS, TYPE_FAMILIES, tagInfo } from '../../src/tags';
import type { DestinationCard, Interest, Need } from '../../src/types';
import { CONTINENTS, type Continent, continentOf } from '../../src/world';
import { C, Chip, ErrorState, FadeIn, type IconName, PressableScale, Segmented, Skeleton, T, smooth } from '../../src/ui';
import { useAsync } from '../../src/useAsync';

const NEED_CHIPS: { key: Need; label: string }[] = [
  { key: 'kids', label: 'Kids' },
  { key: 'halal', label: 'Halal food' },
  { key: 'stepfree', label: 'Step-free' },
  { key: 'solo', label: 'Solo woman' },
  { key: 'quiet', label: 'Quiet & calm' },
  { key: 'vegan', label: 'Vegan' },
];
const NEED_NAME = Object.fromEntries(NEED_CHIPS.map((n) => [n.key, n.label])) as Record<Need, string>;

const MOODS: { key: Interest | 'photo'; label: string; sub?: string; icon: IconName; tile: string; ink: string }[] = [
  ...(['beach', 'nature', 'culture', 'spa', 'adventure'] as Interest[]).map((k) => ({ key: k, ...INTEREST[k] })),
  { key: 'photo', label: 'Find my place', sub: 'Answer 4 questions', icon: 'sparkles-outline', tile: '#E0E7FF', ink: '#4338CA' },
];

const MONTH = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][
  new Date().getMonth()
];

type Match = { have: string[]; miss: string[] };

function DestinationBig({ d, rank, fit, match }: { d: DestinationCard; rank: number; fit: Fit; match?: Match }) {
  const g = gradientFor(d.slug, rank - 1);
  const soon = soonLabel(d);
  const stays = soon
    ? 'Places are joining now'
    : d.fit_count != null && d.fit_count > 0
      ? `${d.fit_count} ${d.fit_count === 1 ? 'stay fits' : 'stays fit'} you`
      : `${d.stay_count} ${d.stay_count === 1 ? 'stay' : 'stays'}`;
  const tone = fitTone(fit.score);
  const good = d.interests[0] ? INTEREST[d.interests[0]].label.split(' ')[0] : '—';
  return (
    <PressableScale
      onPress={() => router.push(`/destination/${d.slug}`)}
      scaleTo={0.98}
      accessibilityRole="button"
      accessibilityLabel={`${d.name}, ${d.country}. ${fit.score}% fit for you. ${fit.reasons.join('. ')}`}
      style={[styles.big, shadowCard]}
    >
      <LinearGradient colors={g} start={{ x: 0.2, y: 0 }} end={{ x: 0.8, y: 1 }} style={styles.bigHero}>
        {d.cover_url ? <Image source={{ uri: mediaUrl(d.cover_url) }} style={StyleSheet.absoluteFill} accessibilityIgnoresInvertColors /> : null}
        <View style={styles.bigCircle} />
        <View style={styles.between}>
          <View style={[styles.glassTag, soon ? { backgroundColor: C.white } : null]}>
            <Ionicons name={soon ? 'time-outline' : 'trending-up'} size={13} color={soon ? C.primary : C.white} />
            <T size={12} weight="700" color={soon ? C.primary : C.white}>
              {soon ?? `#${rank} trending`}
            </T>
          </View>
          {d.best_months ? (
            <View style={styles.glassTag}>
              <Ionicons name="sunny" size={13} color={C.white} />
              <T size={12} weight="700" color={C.white}>
                Best {d.best_months}
              </T>
            </View>
          ) : null}
        </View>
        <View style={{ gap: 2 }}>
          <T size={26} weight="700" color={C.white} style={{ letterSpacing: -0.6, lineHeight: 30 }}>
            {d.name}
          </T>
          <T size={14} weight="500" color="rgba(255,255,255,0.92)">
            {d.country}
            {d.tagline ? ` · ${d.tagline}` : ''}
          </T>
        </View>
      </LinearGradient>
      <View style={styles.bigBody}>
        <View style={styles.between}>
          <View style={styles.fitPill}>
            <T size={12} weight="700" color={C.amberInk}>
              {stays}
            </T>
          </View>
          {d.from_price_cents != null && d.currency ? (
            <T size={13} color={C.muted}>
              From{' '}
              <T size={15} weight="700">
                {money(d.from_price_cents, d.currency)}
              </T>{' '}
              / night
            </T>
          ) : null}
        </View>
        {match && match.have.length + match.miss.length > 0 ? (
          <View style={styles.matchRow} accessibilityLabel={`Matches ${match.have.length} of ${match.have.length + match.miss.length} of your filters`}>
            <View style={[styles.matchPill, match.miss.length === 0 ? { backgroundColor: '#DCFCE7' } : null]}>
              <T size={12} weight="700" color={match.miss.length === 0 ? '#166534' : '#1E3A8A'}>
                {match.miss.length === 0 ? 'Matches all' : `Matches ${match.have.length} of ${match.have.length + match.miss.length}`}
              </T>
            </View>
            <T size={12} color={C.muted} lines={2} style={{ flex: 1 }}>
              {[...match.have.slice(0, 3).map((k) => `✓ ${tagInfo(k)?.label ?? k}`), ...match.miss.slice(0, 2).map((k) => `✗ ${tagInfo(k)?.label ?? k}`)].join('  ')}
            </T>
          </View>
        ) : null}
        <View style={styles.fitRow}>
          <View style={[styles.score, { backgroundColor: tone.bg }]}>
            <T size={16} weight="700" color={tone.ink} style={{ lineHeight: 18 }}>
              {fit.score}%
            </T>
            <T size={10} weight="700" color={tone.ink}>
              FIT
            </T>
          </View>
          <View style={{ flex: 1, gap: 3 }}>
            <T size={13} weight="600" color={C.ink} lines={2}>
              {fit.reasons.slice(0, 3).join(' · ')}
            </T>
            {fit.misses[0] ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                <Ionicons name="alert-circle-outline" size={13} color={C.amberInk} />
                <T size={12} color={C.amberInk} lines={1} style={{ flex: 1 }}>
                  {fit.misses[0]}
                  {fit.misses.length > 1 ? ` (+${fit.misses.length - 1} more)` : ''}
                </T>
              </View>
            ) : null}
          </View>
        </View>
        <View style={styles.factRow}>
          <View style={styles.fact}>
            <T size={11} weight="600" color={C.faint}>
              Good for
            </T>
            <T size={13} weight="700">
              {good}
            </T>
          </View>
          <View style={styles.fact}>
            <T size={11} weight="600" color={C.faint}>
              Stays
            </T>
            <T size={13} weight="700">
              {d.stay_count}
            </T>
          </View>
          <View style={[styles.fact, { flexDirection: 'row', alignItems: 'center', gap: 10 }]}>
            <View style={styles.count}>
              <Ionicons name={d.liked ? 'heart' : 'heart-outline'} size={14} color={C.red} />
              <T size={12} weight="700" color={C.muted}>
                {countLabel(d.like_count)}
              </T>
            </View>
            <View style={styles.count}>
              <Ionicons name="chatbubble-outline" size={13} color={C.muted} />
              <T size={12} weight="700" color={C.muted}>
                {countLabel(d.comment_count)}
              </T>
            </View>
          </View>
        </View>
      </View>
    </PressableScale>
  );
}

function StepLabel({ n, label }: { n: number; label: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 24 }}>
      <View style={styles.stepDot}>
        <T size={11} weight="700" color={C.primary}>
          {n}
        </T>
      </View>
      <T size={13} weight="700" color={C.muted} style={{ letterSpacing: 0.3 }}>
        {label.toUpperCase()}
      </T>
    </View>
  );
}

export default function Explore() {
  const { user } = useAuth();
  const insets = useSafeAreaInsets();
  const places = useAsync(() => api.destinations(), [user?.id, user?.needs.join(',')]);
  const [query, setQuery] = useState('');
  const [picked, setPicked] = useState<Need[]>(() => (user?.needs ?? []).filter((n) => n in NEED_NAME));

  // Follow changes made on the "What matters to you" screen.
  useEffect(() => {
    setPicked((user?.needs ?? []).filter((n) => n in NEED_NAME));
  }, [user?.needs.join(',')]); // eslint-disable-line react-hooks/exhaustive-deps

  const all = places.data ?? [];
  const meetsAll = (d: DestinationCard) => picked.every((p) => d.needs_available.includes(p));
  const rates = useRates();
  const [month, setMonth] = useState<number | null>(null);
  const [order, setOrder] = useState<'trend' | 'fit'>('trend');

  // Explore filters. Where → kind of place → things to do narrow the list; More filters rank it.
  const [continent, setContinent] = useState<Continent | 'Other' | null>(null);
  const [country, setCountry] = useState<string | null>(null);
  const [steps, setSteps] = useState<Record<string, string[]>>({});
  const [families, setFamilies] = useState<string[]>([]);
  const [prefs, setPrefs] = useState<string[]>([]);
  const [fullOnly, setFullOnly] = useState(false);
  const [sheet, setSheet] = useState(false);
  const has = (d: DestinationCard, k: string) => (d.tags ?? []).includes(k);
  const inWhere = (d: DestinationCard) => (!continent || continentOf(d.country) === continent) && (!country || d.country === country);
  // Passes every step except `skip` (so a step's chip counts show what picking that chip would give).
  // Place types that count: picked sub-types, else every type in the picked families.
  const typeWant = steps.type?.length ? steps.type : familyTypes(families);
  const passSteps = (d: DestinationCard, skip?: string) =>
    (skip === 'type' || !typeWant.length || typeWant.some((k) => has(d, k))) &&
    STEP_GROUPS.every((grp) => grp.key === 'type' || grp.key === skip || !(steps[grp.key]?.length) || steps[grp.key].some((k) => has(d, k)));
  const filtered = useMemo(() => all.filter((d) => inWhere(d) && passSteps(d)), [all, continent, country, steps, families]); // eslint-disable-line react-hooks/exhaustive-deps
  const matchOf = (d: DestinationCard): Match => ({ have: prefs.filter((k) => has(d, k)), miss: prefs.filter((k) => !has(d, k)) });

  const fits = useMemo(() => {
    const who = { interests: user?.interests ?? [], needs: picked, budget: user?.budget ?? null };
    return new Map(all.map((d) => [d.slug, fitFor(d, who, month, rates?.usd_per ?? null)]));
  }, [all, picked, month, rates, user?.interests, user?.budget]);
  const fitOf = (d: DestinationCard) => fits.get(d.slug) as Fit;
  // Trending: the server's order with stays for all your needs first. Best for you: highest fit first.
  // With preferences picked, places matching more of them always come first.
  const shown = useMemo(() => {
    let list = order === 'fit' ? [...filtered].sort((a, b) => fitOf(b).score - fitOf(a).score) : [...filtered.filter(meetsAll), ...filtered.filter((d) => !meetsAll(d))];
    if (prefs.length) {
      if (fullOnly) list = list.filter((d) => prefs.every((k) => has(d, k)));
      list = list.map((d, i) => ({ d, i, n: prefs.filter((k) => has(d, k)).length })).sort((a, b) => b.n - a.n || a.i - b.i).map((x) => x.d);
    }
    return list;
  }, [filtered, picked, order, fits, prefs, fullOnly]); // eslint-disable-line react-hooks/exhaustive-deps
  const matching = useMemo(() => filtered.filter(meetsAll).length, [filtered, picked]); // eslint-disable-line react-hooks/exhaustive-deps

  // Chip counts. Chips with nothing behind them hide (unless picked), so a tap never leads to an empty list.
  const continentCounts = useMemo(() => {
    const m = new Map<string, number>();
    for (const d of all) if (passSteps(d)) m.set(continentOf(d.country), (m.get(continentOf(d.country)) ?? 0) + 1);
    return m;
  }, [all, steps, families]); // eslint-disable-line react-hooks/exhaustive-deps
  const countryCounts = useMemo(() => {
    const m = new Map<string, number>();
    for (const d of all) if (continentOf(d.country) === continent && passSteps(d)) m.set(d.country, (m.get(d.country) ?? 0) + 1);
    return [...m.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  }, [all, continent, steps, families]); // eslint-disable-line react-hooks/exhaustive-deps
  const stepCount = (group: string, k: string) => all.filter((d) => inWhere(d) && passSteps(d, group) && has(d, k)).length;
  const prefCount = (k: string) => filtered.filter((d) => has(d, k)).length;
  const toggleStep = (group: string, k: string) => {
    smooth();
    setSteps((s) => {
      const cur = s[group] ?? [];
      return { ...s, [group]: cur.includes(k) ? cur.filter((x) => x !== k) : [...cur, k] };
    });
  };
  const togglePref = (k: string) => setPrefs((p) => (p.includes(k) ? p.filter((x) => x !== k) : [...p, k]));
  const familyCount = (fam: (typeof TYPE_FAMILIES)[number]) => all.filter((d) => inWhere(d) && passSteps(d, 'type') && fam.types.some((k) => has(d, k))).length;
  const toggleFamily = (key: string) => {
    smooth();
    const fam = TYPE_FAMILIES.find((f) => f.key === key);
    if (families.includes(key)) {
      setFamilies((f) => f.filter((x) => x !== key));
      // Drop sub-types that belonged to it.
      setSteps((s) => ({ ...s, type: (s.type ?? []).filter((t) => !fam?.types.includes(t)) }));
    } else setFamilies((f) => [...f, key]);
  };
  const stepPicked = [
    ...(steps.type?.length ? [] : TYPE_FAMILIES.filter((f) => families.includes(f.key)).map((f) => f.label)),
    ...STEP_GROUPS.flatMap((grp) => steps[grp.key] ?? []),
  ];
  const moreCount = prefs.length + (month ? 1 : 0) + picked.length;
  const anyFilter = !!continent || stepPicked.length > 0 || prefs.length > 0;
  const clearAll = () => {
    smooth();
    setContinent(null);
    setCountry(null);
    setSteps({});
    setFamilies([]);
    setPrefs([]);
    setFullOnly(false);
    setMonth(null);
  };
  const summary = [continent && (country ? `${continent} › ${country}` : continent), ...stepPicked.map((k) => tagInfo(k)?.label ?? k)].filter(Boolean).join(' · ');

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return all.filter((d) => `${d.name} ${d.country} ${d.city} ${d.tagline}`.toLowerCase().includes(q)).slice(0, 6);
  }, [query, all]);

  const moodSub = (k: Interest | 'photo') => {
    if (k === 'photo') return 'Answer 4 questions';
    const names = all.filter((d) => d.interests.includes(k)).map((d) => d.name);
    return names.length ? names.slice(0, 2).join(', ') : INTEREST[k].sub;
  };

  const toggle = (n: Need) => {
    smooth();
    setPicked((p) => (p.includes(n) ? p.filter((x) => x !== n) : [...p, n]));
  };

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: C.page }}
      contentContainerStyle={{ paddingTop: insets.top + 16, paddingBottom: insets.bottom + 130, gap: 24 }}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      refreshControl={<RefreshControl refreshing={places.refreshing} tintColor={C.primary} onRefresh={() => places.reload(true)} />}
    >
      <FadeIn style={{ paddingHorizontal: 24, gap: 14 }}>
        <T size={28} weight="700" style={{ letterSpacing: -0.8, lineHeight: 34 }}>
          Explore
        </T>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <View style={[styles.search, shadowSoft]}>
            <Ionicons name="search" size={18} color={C.faint} />
            <TextInput
              value={query}
              onChangeText={(t) => {
                smooth(180);
                setQuery(t);
              }}
              placeholder="Search city or country"
              placeholderTextColor={C.faint}
              accessibilityLabel="Search city or country"
              returnKeyType="search"
              onSubmitEditing={() => matches[0] && router.push(`/destination/${matches[0].slug}`)}
              style={styles.searchInput}
            />
            {query ? (
              <PressableScale onPress={() => setQuery('')} accessibilityLabel="Clear search" style={styles.clear}>
                <Ionicons name="close" size={14} color={C.muted} />
              </PressableScale>
            ) : null}
          </View>
          <PressableScale
            onPress={() => router.navigate('/map')}
            accessibilityRole="button"
            accessibilityLabel="Open the map"
            style={[styles.mapBtn, shadowBlue]}
          >
            <Ionicons name="map" size={18} color={C.white} />
            <T size={14} weight="700" color={C.white}>
              Map
            </T>
          </PressableScale>
          <PressableScale
            onPress={() => router.navigate({ pathname: '/map', params: { near: '1' } })}
            accessibilityRole="button"
            accessibilityLabel="Near me"
            style={styles.nearBtn}
          >
            <Ionicons name="navigate" size={19} color="#15803D" />
          </PressableScale>
        </View>
        {matches.length ? (
          <View style={[styles.results, shadowSoft]}>
            {matches.map((d, i) => (
              <PressableScale
                key={d.slug}
                onPress={() => router.push(`/destination/${d.slug}`)}
                style={[styles.resultRow, i < matches.length - 1 ? styles.resultLine : null]}
              >
                <Ionicons name="location-outline" size={18} color={C.primary} />
                <T size={15} weight="600" style={{ flex: 1 }}>
                  {d.name}
                  <T size={14} color={C.muted}>
                    {' '}
                    · {d.country}
                  </T>
                </T>
                <Ionicons name="chevron-forward" size={16} color={C.slate} />
              </PressableScale>
            ))}
          </View>
        ) : query.trim() && !places.loading ? (
          <T size={14} color={C.muted}>
            No destination called “{query.trim()}” yet.
          </T>
        ) : null}
      </FadeIn>

      <FadeIn index={1} style={styles.moods}>
        {MOODS.map((m) => (
          <PressableScale
            key={m.key}
            outerStyle={styles.moodOuter}
            onPress={() =>
              m.key === 'photo' ? router.push('/find') : router.push(`/mood/${m.key}`)
            }
            accessibilityRole="button"
            accessibilityLabel={m.label}
            style={[styles.mood, { backgroundColor: m.tile }]}
          >
            <View style={styles.moodIcon}>
              <Ionicons name={m.icon} size={20} color={m.ink} />
            </View>
            <View style={{ flex: 1 }}>
              <T size={14} weight="700" color={C.ink} lines={1}>
                {m.label}
              </T>
              <T size={12} color={m.ink} lines={1}>
                {moodSub(m.key)}
              </T>
            </View>
          </PressableScale>
        ))}
      </FadeIn>

      <View style={{ gap: 12 }}>
        <SectionHead
          title="Destinations"
          sub={
            places.loading
              ? 'Loading…'
              : `${all.length} ${all.length === 1 ? 'place' : 'places'}${picked.length ? ` · ${matching} with stays for your needs` : ''}`
          }
          action="View on map"
          onAction={() => router.navigate('/map')}
        />
        {/* 1 · Where */}
        <View style={{ gap: 8 }}>
          <StepLabel n={1} label="Where" />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
            <Chip label="Anywhere" on={!continent} onPress={() => { smooth(); setContinent(null); setCountry(null); }} />
            {[...CONTINENTS, 'Other' as const]
              .filter((c) => (continentCounts.get(c) ?? 0) > 0 || continent === c)
              .map((c) => (
                <Chip
                  key={c}
                  label={`${c} · ${continentCounts.get(c) ?? 0}`}
                  on={continent === c}
                  onPress={() => {
                    smooth();
                    setContinent(continent === c ? null : c);
                    setCountry(null);
                  }}
                />
              ))}
          </ScrollView>
          {continent && countryCounts.length > 1 ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
              <Chip small tone="blue" label={`All of ${continent}`} on={!country} onPress={() => { smooth(); setCountry(null); }} />
              {countryCounts.map(([name, n]) => (
                <Chip key={name} small tone="blue" label={`${name} · ${n}`} on={country === name} onPress={() => { smooth(); setCountry(country === name ? null : name); }} />
              ))}
            </ScrollView>
          ) : null}
        </View>

        {/* 2 · Kind of place: five families, then the types inside the ones picked */}
        <View style={{ gap: 8 }}>
          <StepLabel n={2} label="What kind of place" />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
            {TYPE_FAMILIES.map((fam) => {
              const n = familyCount(fam);
              const on = families.includes(fam.key);
              if (!n && !on) return null;
              return (
                <PressableScale
                  key={fam.key}
                  haptic="select"
                  onPress={() => toggleFamily(fam.key)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: on }}
                  accessibilityLabel={`${fam.label}, ${n} places`}
                  style={[styles.family, on ? styles.familyOn : null]}
                >
                  <T size={22}>{fam.emoji}</T>
                  <T size={13} weight="700" color={on ? C.white : C.ink} lines={1}>
                    {fam.label}
                  </T>
                  <T size={11} color={on ? '#DBEAFE' : C.muted} lines={1}>
                    {n} {n === 1 ? 'place' : 'places'}
                  </T>
                </PressableScale>
              );
            })}
          </ScrollView>
          {families.length ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
              {familyTypes(families)
                .map((k) => ({ k, info: tagInfo(k), n: stepCount('type', k) }))
                .filter((x) => x.n > 0 || (steps.type ?? []).includes(x.k))
                .map(({ k, info, n }) => (
                  <Chip key={k} small tone="blue" label={`${info?.emoji ?? ''} ${info?.label ?? k} · ${n}`} on={(steps.type ?? []).includes(k)} onPress={() => toggleStep('type', k)} />
                ))}
            </ScrollView>
          ) : null}
        </View>

        {/* 3 · Things to do */}
        {STEP_GROUPS.filter((grp) => grp.key !== 'type').map((grp) => {
          const items = grp.items.filter((it) => (steps[grp.key] ?? []).includes(it.key) || stepCount(grp.key, it.key) > 0);
          if (!items.length) return null;
          return (
            <View key={grp.key} style={{ gap: 8 }}>
              <StepLabel n={3} label={grp.label} />
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
                {items.map((it) => {
                  const on = (steps[grp.key] ?? []).includes(it.key);
                  return <Chip key={it.key} label={`${it.emoji} ${it.label} · ${stepCount(grp.key, it.key)}`} on={on} onPress={() => toggleStep(grp.key, it.key)} />;
                })}
              </ScrollView>
            </View>
          );
        })}

        <View style={{ paddingHorizontal: 24, flexDirection: 'row', gap: 8, alignItems: 'center' }}>
          <PressableScale onPress={() => setSheet(true)} accessibilityRole="button" accessibilityLabel={`More filters${moreCount ? `, ${moreCount} picked` : ''}`} style={[styles.moreBtn, moreCount ? styles.moreOn : null]}>
            <Ionicons name="options-outline" size={17} color={moreCount ? C.white : C.ink} />
            <T size={14} weight="700" color={moreCount ? C.white : C.ink}>
              More filters{moreCount ? ` · ${moreCount}` : ''}
            </T>
          </PressableScale>
          <View style={{ flex: 1 }}>
            <Segmented<'trend' | 'fit'>
              value={order}
              onChange={(k) => {
                smooth();
                setOrder(k);
              }}
              options={[
                { key: 'trend', label: 'Trending' },
                { key: 'fit', label: 'Best for you' },
              ]}
            />
          </View>
        </View>
        {anyFilter || moreCount ? (
          <View style={styles.summary} accessibilityLiveRegion="polite">
            <T size={13} weight="600" color={C.ink} style={{ flex: 1 }} lines={2}>
              {shown.length} {shown.length === 1 ? 'place' : 'places'}
              {summary ? ` · ${summary}` : ''}
              {prefs.length ? ` · ranked by ${prefs.length} ${prefs.length === 1 ? 'preference' : 'preferences'}` : ''}
            </T>
            <PressableScale onPress={clearAll} accessibilityRole="button" style={{ minHeight: 32, justifyContent: 'center' }}>
              <T size={13} weight="700" color={C.primary}>
                Clear
              </T>
            </PressableScale>
          </View>
        ) : null}
        <View style={{ paddingHorizontal: 24, gap: 14 }}>
          {places.loading ? (
            <>
              <Skeleton style={{ height: 250, borderRadius: 24 }} />
              <Skeleton style={{ height: 250, borderRadius: 24 }} />
            </>
          ) : places.error ? (
            <ErrorState message={places.error.message} onRetry={() => places.reload()} />
          ) : shown.length === 0 && all.length ? (
            <FadeIn style={styles.none}>
              <Ionicons name="filter-outline" size={22} color={C.amberInk} />
              <View style={{ flex: 1, gap: 4 }}>
                <T size={15} weight="700">
                  Nothing matches all of that
                </T>
                <T size={13} color={C.muted}>
                  Try fewer filters, or turn off “Only full matches”.
                </T>
                <PressableScale onPress={clearAll} accessibilityRole="button" style={{ alignSelf: 'flex-start', minHeight: 32, justifyContent: 'center' }}>
                  <T size={13} weight="700" color={C.primary}>
                    Clear filters
                  </T>
                </PressableScale>
              </View>
            </FadeIn>
          ) : shown.length ? (
            shown.map((d, i) => (
              <FadeIn key={d.slug} index={Math.min(i, 5)}>
                <DestinationBig d={d} rank={all.indexOf(d) + 1} fit={fitOf(d)} match={prefs.length ? matchOf(d) : undefined} />
              </FadeIn>
            ))
          ) : (
            <FadeIn style={styles.none}>
              <Ionicons name="compass-outline" size={22} color={C.amberInk} />
              <View style={{ flex: 1 }}>
                <T size={15} weight="700">
                  No destinations yet
                </T>
                <T size={13} color={C.muted}>
                  Romoa is adding destinations now. Pull down to check again.
                </T>
              </View>
            </FadeIn>
          )}
        </View>
      </View>

      {all.length ? (
        <View style={{ gap: 12 }}>
          <SectionHead title={`Popular for ${MONTH} trips`} icon="flame" />
          <View style={{ paddingHorizontal: 24, gap: 8 }}>
            {all.slice(0, 4).map((d, i) => (
              <FadeIn key={d.slug} index={i}>
                <PressableScale onPress={() => router.push(`/destination/${d.slug}`)} accessibilityRole="button" style={styles.popRow}>
                  <LinearGradient colors={gradientFor(d.slug, i)} style={styles.popTile}>
                    <T size={14} weight="700" color={C.white}>
                      #{i + 1}
                    </T>
                  </LinearGradient>
                  <View style={{ flex: 1, gap: 2 }}>
                    <T size={15} weight="700">
                      {d.name}
                    </T>
                    <T size={13} color={C.muted} lines={1}>
                      {[
                        d.country,
                        d.fit_count ? `${d.fit_count} ${d.fit_count === 1 ? 'stay fits' : 'stays fit'} you` : null,
                        d.from_price_cents != null && d.currency ? `from ${money(d.from_price_cents, d.currency)}` : null,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </T>
                  </View>
                  <Ionicons name="chevron-forward" size={18} color={C.slate} />
                </PressableScale>
              </FadeIn>
            ))}
          </View>
        </View>
      ) : null}
      <Modal visible={sheet} animationType="slide" transparent onRequestClose={() => setSheet(false)}>
        <Pressable style={styles.scrim} onPress={() => setSheet(false)} accessibilityLabel="Close filters" />
        <View style={[styles.sheet, { paddingBottom: insets.bottom + 12 }]}>
          <View style={styles.grab} />
          <View style={styles.sheetHead}>
            <T size={20} weight="700" style={{ flex: 1 }}>
              More filters
            </T>
            {moreCount ? (
              <PressableScale
                onPress={() => {
                  smooth();
                  setPrefs([]);
                  setMonth(null);
                  setFullOnly(false);
                }}
                accessibilityRole="button"
                style={{ minHeight: 36, justifyContent: 'center', paddingHorizontal: 6 }}
              >
                <T size={14} weight="700" color={C.primary}>
                  Reset
                </T>
              </PressableScale>
            ) : null}
          </View>
          <T size={13} color={C.muted} style={{ paddingHorizontal: 20, marginTop: -4 }}>
            Pick what matters to you. Places that match more of them come first.
          </T>
          <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingVertical: 12, gap: 18 }} showsVerticalScrollIndicator={false}>
            <View style={{ gap: 8 }}>
              <T size={14} weight="700">
                Going in
              </T>
              <View style={styles.wrap}>
                <Chip small label="Any time" on={month == null} onPress={() => { smooth(); setMonth(null); }} />
                {MONTHS.map((m, i) => (
                  <Chip key={m} small label={m} on={month === i + 1} onPress={() => { smooth(); setMonth(month === i + 1 ? null : i + 1); }} />
                ))}
              </View>
            </View>
            <View style={{ gap: 8 }}>
              <T size={14} weight="700">
                Your needs at the stay
              </T>
              <View style={styles.wrap}>
                {NEED_CHIPS.map((n) => (
                  <Chip key={n.key} small tone="amber" label={picked.includes(n.key) ? `✓ ${n.label}` : n.label} on={picked.includes(n.key)} onPress={() => toggle(n.key)} />
                ))}
              </View>
            </View>
            {PREF_GROUPS.map((grp) => {
              const items = grp.items.filter((it) => prefs.includes(it.key) || prefCount(it.key) > 0);
              if (!items.length) return null;
              return (
                <View key={grp.key} style={{ gap: 8 }}>
                  <T size={14} weight="700">
                    {grp.label}
                  </T>
                  <View style={styles.wrap}>
                    {items.map((it) => (
                      <Chip key={it.key} small label={`${it.emoji} ${it.label}`} on={prefs.includes(it.key)} onPress={() => { smooth(); togglePref(it.key); }} />
                    ))}
                  </View>
                </View>
              );
            })}
            {prefs.length ? (
              <View style={styles.fullRow}>
                <View style={{ flex: 1 }}>
                  <T size={14} weight="700">
                    Only full matches
                  </T>
                  <T size={12} color={C.muted}>
                    Hide places that miss any of your preferences
                  </T>
                </View>
                <Switch value={fullOnly} onValueChange={(v) => { smooth(); setFullOnly(v); }} trackColor={{ true: C.primary, false: C.line }} accessibilityLabel="Only full matches" />
              </View>
            ) : null}
          </ScrollView>
          <View style={{ paddingHorizontal: 20 }}>
            <PressableScale onPress={() => setSheet(false)} accessibilityRole="button" style={styles.showBtn}>
              <T size={16} weight="700" color={C.white}>
                Show {shown.length} {shown.length === 1 ? 'place' : 'places'}
              </T>
            </PressableScale>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  between: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
  search: {
    flex: 1,
    height: 52,
    borderRadius: 18,
    backgroundColor: C.white,
    borderWidth: 1,
    borderColor: C.line,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    gap: 8,
  },
  searchInput: { flex: 1, fontSize: 15, color: C.ink, paddingVertical: 0 },
  clear: { width: 26, height: 26, borderRadius: 13, backgroundColor: '#F1F5F9', alignItems: 'center', justifyContent: 'center' },
  mapBtn: { height: 52, paddingHorizontal: 14, borderRadius: 18, backgroundColor: C.primary, flexDirection: 'row', alignItems: 'center', gap: 6 },
  nearBtn: { width: 52, height: 52, borderRadius: 18, backgroundColor: '#DCFCE7', alignItems: 'center', justifyContent: 'center' },
  results: { backgroundColor: C.white, borderRadius: 18, borderWidth: 1, borderColor: C.line, overflow: 'hidden' },
  resultRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, minHeight: 50 },
  resultLine: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line },
  moods: { flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: 24, gap: 10 },
  moodOuter: { width: '48.4%' },
  mood: { height: 72, borderRadius: 20, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 10 },
  moodIcon: { width: 40, height: 40, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.8)', alignItems: 'center', justifyContent: 'center' },
  big: { borderRadius: 24, backgroundColor: C.white, overflow: 'hidden', borderWidth: 1, borderColor: C.line },
  bigHero: { height: 150, padding: 16, justifyContent: 'space-between', overflow: 'hidden' },
  bigCircle: { position: 'absolute', right: -50, top: -40, width: 170, height: 170, borderRadius: 85, backgroundColor: 'rgba(255,255,255,0.18)' },
  glassTag: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 9, height: 26, borderRadius: 13, backgroundColor: 'rgba(15,23,42,0.28)' },
  bigBody: { padding: 14, gap: 10 },
  chipRow: { gap: 8, paddingHorizontal: 24 },
  family: { width: 116, padding: 12, borderRadius: 18, backgroundColor: C.white, borderWidth: 1, borderColor: C.line, gap: 3 },
  familyOn: { backgroundColor: C.primary, borderColor: C.primary },
  stepDot: { width: 20, height: 20, borderRadius: 10, backgroundColor: C.soft, alignItems: 'center', justifyContent: 'center' },
  moreBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, minHeight: 44, borderRadius: 14, backgroundColor: C.white, borderWidth: 1, borderColor: C.line },
  moreOn: { backgroundColor: C.ink, borderColor: C.ink },
  summary: { marginHorizontal: 24, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 14, backgroundColor: C.soft },
  scrim: { flex: 1, backgroundColor: 'rgba(15,23,42,0.35)' },
  sheet: { maxHeight: '88%', backgroundColor: C.white, borderTopLeftRadius: 26, borderTopRightRadius: 26, paddingTop: 8, gap: 8 },
  grab: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3, backgroundColor: C.line },
  sheetHead: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingTop: 4 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  fullRow: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 16, backgroundColor: C.page },
  showBtn: { minHeight: 52, borderRadius: 16, backgroundColor: C.primary, alignItems: 'center', justifyContent: 'center' },
  matchRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  matchPill: { paddingHorizontal: 9, paddingVertical: 4, borderRadius: 999, backgroundColor: '#E0E7FF' },
  fitRow: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 10, borderRadius: 16, backgroundColor: '#F8FAFC' },
  score: { width: 54, height: 54, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  fitPill: { paddingHorizontal: 9, paddingVertical: 4, borderRadius: 10, backgroundColor: C.amberSoft },
  factRow: { flexDirection: 'row', gap: 8 },
  fact: { flex: 1, padding: 9, borderRadius: 12, backgroundColor: '#F8FAFC', gap: 1, justifyContent: 'center' },
  count: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  none: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, borderRadius: 20, backgroundColor: C.amberSoft },
  popRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 10,
    borderRadius: 18,
    backgroundColor: C.white,
    borderWidth: 1,
    borderColor: C.line,
  },
  popTile: { width: 48, height: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
});

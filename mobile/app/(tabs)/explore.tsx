import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Image, Modal, Pressable, RefreshControl, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { api, mediaUrl } from '../../src/api';
import { useAuth } from '../../src/auth';
import { useRates } from '../../src/currency';
import { type Fit, MONTHS, fitFor, fitTone } from '../../src/fit';
import { money } from '../../src/format';
import { INTEREST, SectionHead, countLabel, gradientFor, shadowBlue, shadowCard, shadowSoft, soonLabel } from '../../src/kit';
import { type NeedOption, TOP_NEEDS, needMet, needOption, useMyNeeds } from '../../src/needs';
import { PREF_GROUPS } from '../../src/tags';
import type { DestinationCard, Interest } from '../../src/types';
import { C, Chip, ErrorState, FadeIn, type IconName, PressableScale, Segmented, Skeleton, T, smooth } from '../../src/ui';
import { useAsync } from '../../src/useAsync';


const MOODS: { key: Interest | 'photo'; label: string; sub?: string; icon: IconName; tile: string; ink: string }[] = [
  ...(['beach', 'nature', 'culture', 'spa', 'adventure'] as Interest[]).map((k) => ({ key: k, ...INTEREST[k] })),
  { key: 'photo', label: 'Find my place', sub: 'Answer 4 questions', icon: 'sparkles-outline', tile: '#E0E7FF', ink: '#4338CA' },
];

const MONTH = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][
  new Date().getMonth()
];

function DestinationBig({ d, rank, fit }: { d: DestinationCard; rank: number; fit: Fit }) {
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

export default function Explore() {
  const { user } = useAuth();
  const insets = useSafeAreaInsets();
  const places = useAsync(() => api.destinations(), [user?.id, user?.needs.join(',')]);
  const [query, setQuery] = useState('');
  // Your needs: saved on the phone, shared with the destination page's "Is it right for you?".
  const [picks, setPicks] = useMyNeeds(user?.needs ?? []);
  const pickOpts = useMemo(() => picks.map(needOption).filter((o): o is NeedOption => !!o), [picks]);
  const [needSheet, setNeedSheet] = useState(false);

  const all = places.data ?? [];
  const metCount = (d: DestinationCard) => pickOpts.filter((o) => needMet(d, o)).length;
  const rates = useRates();
  const [month, setMonth] = useState<number | null>(null);
  const [order, setOrder] = useState<'trend' | 'fit'>('trend');
  const fits = useMemo(() => {
    const who = { interests: user?.interests ?? [], needs: [], budget: user?.budget ?? null, picks: pickOpts };
    return new Map(all.map((d) => [d.slug, fitFor(d, who, month, rates?.usd_per ?? null)]));
  }, [all, pickOpts, month, rates, user?.interests, user?.budget]);
  const fitOf = (d: DestinationCard) => fits.get(d.slug) as Fit;
  // Trending: the server's order, with places that meet more of your needs first. Best for you: highest fit first.
  const shown = useMemo(
    () =>
      order === 'fit'
        ? [...all].sort((a, b) => fitOf(b).score - fitOf(a).score)
        : all.map((d, i) => ({ d, i, n: metCount(d) })).sort((a, b) => b.n - a.n || a.i - b.i).map((x) => x.d),
    [all, pickOpts, order, fits], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const matching = useMemo(() => all.filter((d) => metCount(d) === pickOpts.length).length, [all, pickOpts]); // eslint-disable-line react-hooks/exhaustive-deps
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

  const toggle = (key: string) => {
    smooth();
    setPicks(picks.includes(key) ? picks.filter((x) => x !== key) : [...picks, key]);
  };
  // Needs picked from "More needs" that aren't in the top row.
  const extraPicks = pickOpts.filter((o) => !TOP_NEEDS.some((t) => t.key === o.key));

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
              : `${all.length} ${all.length === 1 ? 'place' : 'places'}${pickOpts.length ? ` · ${matching} with all your needs` : ''}`
          }
          action="View on map"
          onAction={() => router.navigate('/map')}
        />
        <View style={{ paddingHorizontal: 24 }}>
          <Segmented<'trend' | 'fit'>
            value={order}
            onChange={(k) => {
              smooth();
              setOrder(k);
            }}
            options={[
              { key: 'trend', label: 'Trending', icon: 'trending-up' },
              { key: 'fit', label: 'Best for you', icon: 'sparkles-outline' },
            ]}
          />
        </View>
        <View style={{ gap: 6 }}>
          <T size={12} weight="700" color={C.muted} style={{ paddingHorizontal: 24, letterSpacing: 0.4 }}>
            GOING IN
          </T>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: 24 }}>
            <Chip label="Any time" on={month == null} onPress={() => { smooth(); setMonth(null); }} />
            {MONTHS.map((m, i) => (
              <Chip key={m} label={m} on={month === i + 1} onPress={() => { smooth(); setMonth(month === i + 1 ? null : i + 1); }} />
            ))}
          </ScrollView>
        </View>
        <T size={12} weight="700" color={C.muted} style={{ paddingHorizontal: 24, letterSpacing: 0.4 }}>
          YOUR NEEDS
        </T>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: 24 }}>
          {[...extraPicks, ...TOP_NEEDS].map((n) => {
            const on = picks.includes(n.key);
            return <Chip key={n.key} label={`${on ? '✓' : n.emoji} ${n.label}`} on={on} tone="amber" onPress={() => toggle(n.key)} />;
          })}
          <Chip label="＋ More needs" on={false} onPress={() => setNeedSheet(true)} />
        </ScrollView>
        <View style={{ paddingHorizontal: 24, gap: 14 }}>
          {places.loading ? (
            <>
              <Skeleton style={{ height: 250, borderRadius: 24 }} />
              <Skeleton style={{ height: 250, borderRadius: 24 }} />
            </>
          ) : places.error ? (
            <ErrorState message={places.error.message} onRetry={() => places.reload()} />
          ) : shown.length ? (
            shown.map((d, i) => (
              <FadeIn key={d.slug} index={Math.min(i, 5)}>
                <DestinationBig d={d} rank={all.indexOf(d) + 1} fit={fitOf(d)} />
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
      <Modal visible={needSheet} animationType="slide" transparent onRequestClose={() => setNeedSheet(false)}>
        <Pressable style={styles.scrim} onPress={() => setNeedSheet(false)} accessibilityLabel="Close" />
        <View style={[styles.sheet, { paddingBottom: insets.bottom + 12 }]}>
          <View style={styles.grab} />
          <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20 }}>
            <T size={20} weight="700" style={{ flex: 1 }}>
              Your needs
            </T>
            {picks.length ? (
              <PressableScale onPress={() => { smooth(); setPicks([]); }} accessibilityRole="button" style={{ minHeight: 36, justifyContent: 'center', paddingHorizontal: 6 }}>
                <T size={14} weight="700" color={C.primary}>
                  Clear
                </T>
              </PressableScale>
            ) : null}
          </View>
          <T size={13} color={C.muted} style={{ paddingHorizontal: 20, marginTop: -4 }}>
            Pick everything you need. Places that have more of them come first, and your fit score uses them too.
          </T>
          <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingVertical: 12, gap: 18 }} showsVerticalScrollIndicator={false}>
            <View style={{ gap: 8 }}>
              <T size={14} weight="700">
                Most chosen
              </T>
              <View style={styles.wrap}>
                {TOP_NEEDS.map((n) => (
                  <Chip key={n.key} small tone="amber" label={`${n.emoji} ${n.label}`} on={picks.includes(n.key)} onPress={() => toggle(n.key)} />
                ))}
              </View>
            </View>
            {PREF_GROUPS.map((grp) => {
              const items = grp.items.filter((it) => !TOP_NEEDS.some((t) => t.key === it.key || t.tag === it.key));
              if (!items.length) return null;
              return (
                <View key={grp.key} style={{ gap: 8 }}>
                  <T size={14} weight="700">
                    {grp.label}
                  </T>
                  <View style={styles.wrap}>
                    {items.map((it) => (
                      <Chip key={it.key} small label={`${it.emoji} ${it.label}`} on={picks.includes(it.key)} onPress={() => toggle(it.key)} />
                    ))}
                  </View>
                </View>
              );
            })}
          </ScrollView>
          <View style={{ paddingHorizontal: 20 }}>
            <PressableScale onPress={() => setNeedSheet(false)} accessibilityRole="button" style={styles.showBtn}>
              <T size={16} weight="700" color={C.white}>
                {picks.length ? `Done · ${picks.length} ${picks.length === 1 ? 'need' : 'needs'}` : 'Done'}
              </T>
            </PressableScale>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scrim: { flex: 1, backgroundColor: 'rgba(15,23,42,0.35)' },
  sheet: { maxHeight: '88%', backgroundColor: C.white, borderTopLeftRadius: 26, borderTopRightRadius: 26, paddingTop: 8, gap: 8 },
  grab: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3, backgroundColor: C.line },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  showBtn: { minHeight: 52, borderRadius: 16, backgroundColor: C.primary, alignItems: 'center', justifyContent: 'center' },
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

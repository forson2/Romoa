import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { useMemo } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { api } from '../../src/api';
import { useAuth } from '../../src/auth';
import { useRates } from '../../src/currency';
import { type Fit, fitFor } from '../../src/fit';
import { INTEREST } from '../../src/kit';
import { type NeedOption, TOP_NEEDS, needOption, useMyNeeds } from '../../src/needs';
import { NeedChip, PlaceCard } from '../../src/PlaceCard';
import type { Interest, Place } from '../../src/types';
import { C, ErrorState, FadeIn, PressableScale, Skeleton, T, smooth } from '../../src/ui';
import { useAsync } from '../../src/useAsync';

const MOODS: Interest[] = ['beach', 'nature', 'culture', 'spa', 'adventure'];
const MOOD_NAME: Record<string, string> = { beach: 'Beaches', nature: 'Nature', culture: 'Culture', spa: 'Spa & calm', adventure: 'Adventure', night: 'Nightlife' };
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTH_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** True when this month falls inside a range like "Jun–Oct" or "Dec–Mar". */
function inSeason(range: string, m: number): boolean {
  const parts = range.split(/[–-]/).map((x) => MONTHS.indexOf(x.trim().slice(0, 3)));
  if (parts.length < 2 || parts.some((x) => x < 0)) return false;
  const [a, b] = parts;
  return a <= b ? m >= a && m <= b : m >= a || m <= b;
}

/** The best place for this mood in a destination, e.g. its top beach. */
function topSpot(places: Place[], interest: Interest): Place | undefined {
  const tag = { beach: 'Beaches', culture: 'Culture', nature: 'Nature', adventure: 'Adventure', spa: 'Calm', night: 'Views' }[interest];
  return places.find((p) => p.tag === tag) ?? places.find((p) => p.kind === 'photo');
}

/** Explore → one mood, like Beaches: the places for it, best fit for you first. */
export default function Mood() {
  const { interest } = useLocalSearchParams<{ interest: Interest }>();
  const meta = INTEREST[interest] ?? INTEREST.beach;
  const { user } = useAuth();
  const insets = useSafeAreaInsets();
  const rates = useRates();
  const [picks, setPicks] = useMyNeeds(user?.needs ?? []);
  const pickOpts = useMemo(() => picks.map(needOption).filter((o): o is NeedOption => !!o), [picks]);

  const data = useAsync(async () => {
    const all = await api.destinations();
    const list = all.filter((d) => d.interests.includes(interest));
    const spots = await Promise.all(list.map((d) => api.places(d.slug).catch(() => [] as Place[])));
    return list.map((d, i) => ({ d, spot: topSpot(spots[i], interest) }));
  }, [interest, user?.needs.join(',')]);

  const rows = useMemo(() => {
    const who = { interests: user?.interests ?? [], needs: [], budget: user?.budget ?? null, picks: pickOpts };
    return (data.data ?? [])
      .map((r) => ({ ...r, fit: fitFor(r.d, who, null, rates?.usd_per ?? null) as Fit }))
      .sort((a, b) => b.fit.score - a.fit.score);
  }, [data.data, pickOpts, rates, user?.interests, user?.budget]);

  const month = new Date().getMonth();
  const inNow = rows.filter((r) => r.d.best_months && inSeason(r.d.best_months, month));
  const toggle = (key: string) => {
    smooth();
    setPicks(picks.includes(key) ? picks.filter((x) => x !== key) : [...picks, key]);
  };
  const extraPicks = pickOpts.filter((o) => !TOP_NEEDS.some((t) => t.key === o.key));
  const n = rows.length;

  return (
    <View style={{ flex: 1, backgroundColor: C.page }}>
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + 12, paddingBottom: insets.bottom + 40, gap: 20 }} showsVerticalScrollIndicator={false}>
        <FadeIn style={styles.top}>
          <PressableScale onPress={() => (router.canGoBack() ? router.back() : router.replace('/explore'))} accessibilityRole="button" accessibilityLabel="Back to Explore" style={styles.round}>
            <Ionicons name="chevron-back" size={20} color={C.ink} />
          </PressableScale>
          <T size={15} weight="700" color={C.faint} style={{ flex: 1 }}>
            Explore
          </T>
          <PressableScale onPress={() => router.navigate('/map')} accessibilityRole="button" style={styles.mapBtn}>
            <Ionicons name="map-outline" size={16} color={C.ink} />
            <T size={14} weight="700">
              Map
            </T>
          </PressableScale>
        </FadeIn>

        <FadeIn index={1} style={{ paddingHorizontal: 24, flexDirection: 'row', alignItems: 'center', gap: 14 }}>
          <View style={styles.icon}>
            <Ionicons name={meta.icon} size={24} color={C.primary} />
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <T size={30} weight="800" style={{ letterSpacing: -0.9, lineHeight: 36 }}>
              {MOOD_NAME[interest] ?? meta.label}
            </T>
            <T size={14} color={C.faint}>
              {data.loading ? 'Finding places…' : `${n === 1 ? '1 place' : `${n} places`} · best fit for you first`}
            </T>
          </View>
        </FadeIn>

        <FadeIn index={2}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: 24 }}>
            {MOODS.map((k) => {
              const on = k === interest;
              return (
                <PressableScale key={k} onPress={() => !on && router.replace(`/mood/${k}`)} accessibilityRole="button" accessibilityState={{ selected: on }} style={[styles.mood, on && styles.moodOn]}>
                  <Ionicons name={INTEREST[k].icon} size={16} color={on ? C.white : C.primary} />
                  <T size={13.5} weight="600" color={on ? C.white : C.ink}>
                    {MOOD_NAME[k]}
                  </T>
                </PressableScale>
              );
            })}
          </ScrollView>
        </FadeIn>

        <FadeIn index={3} style={{ gap: 8 }}>
          <T size={11} weight="700" color={C.faint} style={{ letterSpacing: 1.2, paddingHorizontal: 24 }}>
            YOUR NEEDS
          </T>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: 24 }}>
            <PressableScale onPress={() => router.navigate('/explore')} accessibilityRole="button" style={styles.more}>
              <T size={13} weight="600" color={C.muted}>
                + More needs
              </T>
            </PressableScale>
            {[...extraPicks, ...TOP_NEEDS].map((o) => (
              <NeedChip key={o.key} label={o.label} on={picks.includes(o.key)} onPress={() => toggle(o.key)} />
            ))}
          </ScrollView>
        </FadeIn>

        {inNow.length ? (
          <FadeIn index={4} style={styles.tip}>
            <Ionicons name="sunny-outline" size={18} color="#7A4B00" />
            <T size={13} color="#33415C" style={{ flex: 1, lineHeight: 18 }}>
              <T size={13} weight="700">
                {MONTH_LONG[month]} is a great time
              </T>{' '}
              for {inNow.slice(0, 2).map((r) => r.d.name).join(' and ')}: {inNow.length === 1 ? 'it is' : 'they are'} in season now.
            </T>
          </FadeIn>
        ) : null}

        <View style={{ paddingHorizontal: 24, gap: 14 }}>
          {data.loading ? (
            <>
              <Skeleton style={{ height: 290, borderRadius: 20 }} />
              <Skeleton style={{ height: 290, borderRadius: 20 }} />
            </>
          ) : data.error ? (
            <ErrorState message={data.error.message} onRetry={() => data.reload()} />
          ) : n === 0 ? (
            <T color={C.muted}>No destinations for this yet. More are coming.</T>
          ) : (
            rows.map(({ d, spot, fit }, i) => (
              <FadeIn key={d.slug} index={5 + Math.min(i, 5)}>
                <PlaceCard
                  d={d}
                  i={i}
                  fit={fit}
                  needs={pickOpts}
                  extra={
                    spot || d.best_months ? (
                      <View style={styles.extra}>
                        {spot ? (
                          <View style={styles.extraRow}>
                            <Ionicons name="location-outline" size={15} color={C.primary} />
                            <T size={13} color="#334155" style={{ flex: 1 }} lines={1}>
                              {spot.name}
                              {spot.best_time ? `: ${spot.best_time}` : spot.note ? `: ${spot.note.toLowerCase()}` : ''}
                            </T>
                          </View>
                        ) : null}
                        {d.best_months ? (
                          <View style={styles.extraRow}>
                            <Ionicons name="calendar-outline" size={15} color={C.primary} />
                            <T size={13} color="#334155">
                              {inSeason(d.best_months, month) ? `In season in ${MONTH_LONG[month]}` : `Best ${d.best_months}`}
                            </T>
                          </View>
                        ) : null}
                      </View>
                    ) : null
                  }
                />
              </FadeIn>
            ))
          )}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  top: { paddingHorizontal: 24, flexDirection: 'row', alignItems: 'center', gap: 12 },
  round: { width: 44, height: 44, borderRadius: 22, borderWidth: 1, borderColor: C.line, backgroundColor: C.white, alignItems: 'center', justifyContent: 'center' },
  mapBtn: { height: 40, paddingHorizontal: 14, borderRadius: 20, backgroundColor: C.white, borderWidth: 1, borderColor: C.line, flexDirection: 'row', alignItems: 'center', gap: 6 },
  icon: { width: 52, height: 52, borderRadius: 16, backgroundColor: '#EEF4FF', alignItems: 'center', justifyContent: 'center' },
  mood: { height: 40, paddingLeft: 11, paddingRight: 14, borderRadius: 20, borderWidth: 1.5, borderColor: C.line, backgroundColor: C.white, flexDirection: 'row', alignItems: 'center', gap: 7 },
  moodOn: { backgroundColor: C.ink, borderColor: C.ink },
  more: { height: 36, paddingHorizontal: 12, borderRadius: 18, borderWidth: 1, borderStyle: 'dashed', borderColor: C.slate, justifyContent: 'center' },
  tip: { marginHorizontal: 24, paddingVertical: 12, paddingHorizontal: 14, borderRadius: 14, backgroundColor: '#FFF4CC', borderWidth: 1, borderColor: '#FFD966', flexDirection: 'row', alignItems: 'center', gap: 10 },
  extra: { marginTop: 4, paddingTop: 10, borderTopWidth: 1, borderTopColor: '#F1F5F9', gap: 6 },
  extraRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
});

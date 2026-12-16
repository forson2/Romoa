import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useLocalSearchParams } from 'expo-router';
import { useMemo } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { api } from '../../src/api';
import { useAuth } from '../../src/auth';
import { money } from '../../src/format';
import { INTEREST, gradientFor, shadowCard } from '../../src/kit';
import type { Interest, Place } from '../../src/types';
import { C, ErrorState, FadeIn, PressableScale, RoundButton, Skeleton, T } from '../../src/ui';
import { useAsync } from '../../src/useAsync';

const NEED_SHORT: Record<string, string> = { kids: 'Kids', halal: 'Halal', stepfree: 'Step-free', solo: 'Solo', quiet: 'Quiet', vegan: 'Vegan', gluten: 'Gluten-free', pets: 'Pets', photo: 'Photos' };
const BUDGET: Record<string, string> = { low: 'Budget', mid: 'Mid-range', high: 'Luxury' };
const MONTH = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][new Date().getMonth()];

/** The best place for this mood in a destination, e.g. its top beach. */
function topSpot(places: Place[], interest: Interest): Place | undefined {
  const tag = { beach: 'Beaches', culture: 'Culture', nature: 'Nature', adventure: 'Adventure', spa: 'Calm', night: 'Views' }[interest];
  return places.find((p) => p.tag === tag) ?? places.find((p) => p.kind === 'photo');
}

export default function Mood() {
  const { interest } = useLocalSearchParams<{ interest: Interest }>();
  const meta = INTEREST[interest] ?? INTEREST.beach;
  const { user } = useAuth();
  const insets = useSafeAreaInsets();

  const data = useAsync(async () => {
    const all = await api.destinations();
    const list = all.filter((d) => d.interests.includes(interest)).sort((a, b) => (b.fit_count ?? 0) - (a.fit_count ?? 0));
    const spots = await Promise.all(list.map((d) => api.places(d.slug).catch(() => [] as Place[])));
    return list.map((d, i) => ({ d, rank: all.indexOf(d), spot: topSpot(spots[i], interest) }));
  }, [interest, user?.needs.join(',')]);

  const chips = useMemo(() => {
    const out: string[] = [];
    if (user?.needs.length) out.push(`Your needs: ${user.needs.map((n) => NEED_SHORT[n] ?? n).join(' · ')}`);
    out.push(MONTH);
    if (user?.budget) out.push(BUDGET[user.budget]);
    return out;
  }, [user?.needs, user?.budget]);

  const n = data.data?.length ?? 0;
  return (
    <View style={{ flex: 1, backgroundColor: C.page }}>
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + 12, paddingBottom: insets.bottom + 40, gap: 18 }} showsVerticalScrollIndicator={false}>
        <FadeIn style={{ paddingHorizontal: 24, gap: 12 }}>
          <View style={styles.top}>
            <RoundButton icon="chevron-back" label="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/explore'))} />
            <PressableScale onPress={() => router.navigate('/map')} accessibilityRole="button" style={styles.mapBtn}>
              <Ionicons name="map" size={16} color={C.primary} />
              <T size={14} weight="700" color={C.primary}>
                Map
              </T>
            </PressableScale>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View style={[styles.icon, { backgroundColor: meta.tile }]}>
              <Ionicons name={meta.icon} size={24} color={meta.ink} />
            </View>
            <View style={{ flex: 1 }}>
              <T size={28} weight="700" style={{ letterSpacing: -0.8, lineHeight: 34 }}>
                {meta.label}
              </T>
              <T size={14} color={C.muted}>
                {data.loading ? 'Finding places…' : `${n === 1 ? '1 place' : `${n} places`} · best fit for you first`}
              </T>
            </View>
          </View>
        </FadeIn>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: 24 }}>
          {chips.map((c, i) => (
            <View key={c} style={[styles.chip, i === 0 && user?.needs.length ? styles.chipAmber : null]}>
              <T size={13} weight="700" color={i === 0 && user?.needs.length ? C.amberInk : C.ink}>
                {c}
              </T>
            </View>
          ))}
        </ScrollView>

        <View style={{ paddingHorizontal: 24, gap: 14 }}>
          {data.loading ? (
            <>
              <Skeleton style={{ height: 210, borderRadius: 24 }} />
              <Skeleton style={{ height: 210, borderRadius: 24 }} />
            </>
          ) : data.error ? (
            <ErrorState message={data.error.message} onRetry={() => data.reload()} />
          ) : n === 0 ? (
            <T color={C.muted}>No destinations for this yet. More are coming.</T>
          ) : (
            data.data?.map(({ d, rank, spot }, i) => (
              <FadeIn key={d.slug} index={i}>
                <PressableScale onPress={() => router.push(`/destination/${d.slug}`)} scaleTo={0.98} accessibilityRole="button" style={[styles.card, shadowCard]}>
                  <LinearGradient colors={gradientFor(d.slug, rank)} start={{ x: 0.2, y: 0 }} end={{ x: 0.8, y: 1 }} style={styles.hero}>
                    <View style={styles.heroCircle} />
                    <T size={24} weight="700" color={C.white} style={{ letterSpacing: -0.6 }}>
                      {d.name}
                    </T>
                    <T size={14} weight="500" color="rgba(255,255,255,0.92)">
                      {d.country} · Good for {d.interests.map((x) => INTEREST[x].label.split(' ')[0].toLowerCase()).join(', ')}
                    </T>
                  </LinearGradient>
                  <View style={{ padding: 14, gap: 10 }}>
                    <View style={styles.row}>
                      <View style={styles.fit}>
                        <T size={12} weight="700" color={C.amberInk}>
                          {d.status === 'soon' ? 'Coming soon' : d.fit_count ? `${d.fit_count} ${d.fit_count === 1 ? 'stay fits' : 'stays fit'} you` : `${d.stay_count} stays`}
                        </T>
                      </View>
                      {d.from_price_cents != null && d.currency ? (
                        <T size={13} color={C.muted}>
                          From <T size={14} weight="700">{money(d.from_price_cents, d.currency)}</T> / night
                        </T>
                      ) : null}
                      {d.best_months ? (
                        <T size={13} color={C.muted}>
                          Best {d.best_months}
                        </T>
                      ) : null}
                    </View>
                    {spot ? (
                      <View style={styles.spot}>
                        <Ionicons name="star" size={14} color="#B45309" />
                        <T size={13} color="#1E293B" style={{ flex: 1 }}>
                          Top spot: <T size={13} weight="700">{spot.name}</T>
                          {spot.best_time ? ` · ${spot.best_time}` : spot.note ? ` · ${spot.note.toLowerCase()}` : ''}
                        </T>
                      </View>
                    ) : null}
                  </View>
                </PressableScale>
              </FadeIn>
            ))
          )}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  mapBtn: { height: 44, paddingHorizontal: 14, borderRadius: 22, backgroundColor: C.white, borderWidth: 1, borderColor: C.line, flexDirection: 'row', alignItems: 'center', gap: 6 },
  icon: { width: 52, height: 52, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  chip: { height: 34, paddingHorizontal: 12, borderRadius: 17, backgroundColor: C.white, borderWidth: 1, borderColor: C.line, justifyContent: 'center' },
  chipAmber: { backgroundColor: C.amberSoft, borderColor: '#F59E0B' },
  card: { borderRadius: 24, backgroundColor: C.white, overflow: 'hidden', borderWidth: 1, borderColor: C.line },
  hero: { height: 120, padding: 16, justifyContent: 'flex-end', overflow: 'hidden' },
  heroCircle: { position: 'absolute', right: -40, top: -50, width: 150, height: 150, borderRadius: 75, backgroundColor: 'rgba(255,255,255,0.18)' },
  row: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 10 },
  fit: { paddingHorizontal: 9, paddingVertical: 4, borderRadius: 10, backgroundColor: C.amberSoft },
  spot: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 10, borderRadius: 12, backgroundColor: '#F8FAFC' },
});

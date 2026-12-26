import { Ionicons } from '@expo/vector-icons';
import type React from 'react';
import { LinearGradient } from '../src/Gradient';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Image, ScrollView, Share, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { api, errorMessage, mediaUrl } from '../src/api';
import { hhmm } from '../src/format';
import { dateRange, daysUntil, gradientFor } from '../src/kit';
import { dayTitle } from '../src/plan';
import { todayIndex, tripLabel, useTrips } from '../src/trips';
import type { Memory, TripDetail } from '../src/types';
import { C, Chip, ErrorState, FadeIn, Loading, PressableScale, RoundButton, Skeleton, T, haptic, smooth, useToast } from '../src/ui';
import { useAsync } from '../src/useAsync';

const MOOD: Record<string, string> = { amazing: 'Amazing', happy: 'Happy', calm: 'Calm', tired: 'Tiring', mixed: 'Mixed' };
const STAR_WORDS = ['Poor', 'Okay', 'Good', 'Great', 'Amazing'];

function Collage({ m }: { m: Memory }) {
  const photos = [...m.photos].sort((a, b) => Number(b.is_cover) - Number(a.is_cover));
  if (!photos.length) return null;
  const [a, b, c] = photos;
  return (
    <View style={styles.collage}>
      <Image source={{ uri: mediaUrl(a.url) }} style={[styles.big, b ? null : { flex: 1 }]} resizeMode="cover" />
      {b ? (
        <View style={{ flex: 1, gap: 3 }}>
          <Image source={{ uri: mediaUrl(b.url) }} style={{ flex: 1 }} resizeMode="cover" />
          {c ? (
            <View style={{ flex: 1 }}>
              <Image source={{ uri: mediaUrl(c.url) }} style={StyleSheet.absoluteFill} resizeMode="cover" />
              {photos.length > 3 ? (
                <View style={styles.more}>
                  <T size={15} weight="700" color={C.white}>
                    +{photos.length - 3}
                  </T>
                </View>
              ) : null}
            </View>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

function Timeline({ trip, chips }: { trip: TripDetail; chips?: React.ReactNode }) {
  const memories = useAsync(() => api.memories(trip.id), [trip.id]);
  const dest = useAsync(() => api.destination(trip.destination.slug), [trip.destination.slug]);
  const toast = useToast();
  const [mine, setMine] = useState<number | null>(null);

  useFocusEffect(
    useCallback(() => {
      memories.reload(true);
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [trip.id]),
  );

  if (memories.loading) return <Skeleton style={{ height: 320, marginHorizontal: 20, borderRadius: 24 }} />;
  if (memories.error) return <ErrorState message={memories.error.message} onRetry={() => memories.reload()} />;
  const list = memories.data ?? [];
  const photos = list.reduce((n, m) => n + m.photos.length, 0);
  const moments = trip.items.filter((i) => i.memory_note).length;
  const cover = list.flatMap((m) => m.photos).find((p) => p.is_cover) ?? list.flatMap((m) => m.photos)[0];
  const today = todayIndex(trip);
  const ended = !!trip.end_date && daysUntil(trip.end_date) < 0;
  const rating = mine ?? dest.data?.my_rating ?? null;

  const rate = async (n: number) => {
    haptic.firm();
    setMine(n);
    try {
      await api.rate(trip.destination.slug, n);
      toast(`You rated ${trip.destination.name} ${STAR_WORDS[n - 1].toLowerCase()}. Thank you!`);
    } catch (e) {
      setMine(null);
      toast(errorMessage(e), 'error');
    }
  };

  return (
    <View style={{ gap: 20 }}>
      <FadeIn style={[styles.coverCard, { marginHorizontal: 20 }]}>
        {cover ? (
          <Image source={{ uri: mediaUrl(cover.url) }} style={StyleSheet.absoluteFill} resizeMode="cover" />
        ) : (
          <View style={[StyleSheet.absoluteFill, { backgroundColor: '#E4E1F5' }]} />
        )}
        <LinearGradient colors={['rgba(15,23,42,0)', 'rgba(15,23,42,0.6)']} style={styles.coverShade} />
        <View style={styles.coverText}>
          <T size={12} weight="700" color="rgba(255,255,255,0.85)" style={{ letterSpacing: 1.2 }}>
            MEMORIES
          </T>
          <T size={26} weight="700" color={C.white} style={{ letterSpacing: -0.6, lineHeight: 30 }}>
            {trip.destination.name}
            {trip.start_date && trip.end_date ? ` · ${dateRange(trip.start_date, trip.end_date)}` : ''}
          </T>
          <T size={13} color="#F1F5F9">
            {list.length} {list.length === 1 ? 'day' : 'days'} saved · {photos} {photos === 1 ? 'photo' : 'photos'} · {moments} {moments === 1 ? 'moment' : 'moments'}
          </T>
        </View>
      </FadeIn>
      {chips}

      <View style={{ paddingHorizontal: 20 }}>
        {Array.from({ length: trip.day_count }, (_, d) => {
          const m = list.find((x) => x.day === d);
          const items = trip.items.filter((i) => i.day === d);
          const allDone = items.length > 0 && items.every((i) => i.done);
          const past = ended || (today != null && d < today);
          const canSave = allDone || past || (today != null && d === today);
          const notes = items.filter((i) => i.memory_note || m?.photos.some((p) => p.plan_item_id === i.id));
          const last = d === trip.day_count - 1;
          return (
            <FadeIn key={d} index={d} style={{ flexDirection: 'row', gap: 12 }}>
              <View style={{ width: 28, alignItems: 'center' }}>
                <View style={[styles.dayDot, { backgroundColor: m ? '#7C3AED' : C.edge }]}>
                  <T size={12} weight="700" color={C.white}>
                    {d + 1}
                  </T>
                </View>
                {last ? null : <View style={styles.dayLine} />}
              </View>
              <View style={{ flex: 1, paddingBottom: last ? 0 : 20, gap: 10 }}>
                <View style={styles.between}>
                  <T size={16} weight="700">
                    {dayTitle(trip, d)}
                  </T>
                  {m?.mood ? (
                    <T size={13} weight="700" color={C.amberInk}>
                      {MOOD[m.mood]}
                    </T>
                  ) : null}
                </View>
                {m ? (
                  <PressableScale
                    scaleTo={0.98}
                    onPress={() => router.push({ pathname: '/memory/[trip]/[day]', params: { trip: trip.id, day: String(d) } })}
                    style={styles.memory}
                  >
                    <Collage m={m} />
                    <View style={{ padding: 12, gap: 8 }}>
                      {m.story ? (
                        <T size={14} color="#1E293B" style={{ lineHeight: 21 }}>
                          {m.story}
                        </T>
                      ) : null}
                      {notes.map((i) => {
                        const n = m.photos.filter((p) => p.plan_item_id === i.id).length;
                        return (
                          <View key={i.id} style={{ flexDirection: 'row', gap: 8 }}>
                            <T size={13} weight="700" color={C.primary} style={{ width: 42 }}>
                              {hhmm(i.at)}
                            </T>
                            <T size={13} color={C.muted} style={{ flex: 1 }}>
                              <T size={13} weight="700">
                                {i.title}
                              </T>
                              {i.memory_note ? ` · “${i.memory_note}”` : ''}
                              {n ? ` · ${n} photo${n > 1 ? 's' : ''}` : ''}
                            </T>
                          </View>
                        );
                      })}
                      <T size={12} weight="700" color={C.primary}>
                        Edit ›
                      </T>
                    </View>
                  </PressableScale>
                ) : canSave ? (
                  <PressableScale
                    haptic="firm"
                    onPress={() => router.push({ pathname: '/memory/[trip]/[day]', params: { trip: trip.id, day: String(d) } })}
                    style={styles.saveCta}
                  >
                    <View style={styles.saveIcon}>
                      <Ionicons name="camera-outline" size={20} color={C.white} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <T size={14} weight="700" color={C.amberInk}>
                        {allDone || past ? `Day ${d + 1} is done · save it as a memory` : `Save today as a memory`}
                      </T>
                      <T size={12} color="#B45309">
                        {items.length ? `${items.filter((i) => i.done).length} of ${items.length} plans ticked off · add photos and a few words` : 'Add photos and a few words'}
                      </T>
                    </View>
                  </PressableScale>
                ) : (
                  <View style={styles.later}>
                    <T size={13} color={C.muted}>
                      Add memories when the day is done. Tick off your plans and this opens.
                    </T>
                  </View>
                )}
              </View>
            </FadeIn>
          );
        })}
      </View>

      {ended || list.length ? (
        <FadeIn style={[styles.rate, { marginHorizontal: 20 }]}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <LinearGradient colors={gradientFor(trip.destination.slug)} style={styles.rateArt} />
            <View style={{ flex: 1 }}>
              <T size={14} weight="700">
                Rate {trip.destination.name}
              </T>
              <T size={12} color={C.muted}>
                Your rating helps rank the best places for the next traveller
              </T>
            </View>
          </View>
          <View style={{ flexDirection: 'row', gap: 6 }}>
            {[1, 2, 3, 4, 5].map((n) => (
              <PressableScale key={n} outerStyle={{ flex: 1 }} haptic={false} onPress={() => rate(n)} accessibilityLabel={`${n} stars`} style={[styles.star, rating === n ? styles.starOn : null]}>
                <T size={17} weight="700" color={rating === n ? C.white : C.ink} style={{ lineHeight: 22 }}>
                {n}
              </T>
              </PressableScale>
            ))}
          </View>
        </FadeIn>
      ) : null}
    </View>
  );
}

export default function Memories() {
  const params = useLocalSearchParams<{ trip?: string }>();
  const { trips, current, ready } = useTrips();
  const insets = useSafeAreaInsets();
  const [tripId, setTripId] = useState<string | null>(params.trip ?? current?.id ?? null);
  const scroll = useRef<ScrollView>(null);
  useEffect(() => {
    if (!tripId && trips[0]) setTripId(trips[0].id);
  }, [tripId, trips]);
  const trip = useAsync(() => (tripId ? (current?.id === tripId ? Promise.resolve(current) : api.trip(tripId)) : Promise.resolve(null)), [tripId, current?.id === tripId ? current : null]);

  return (
    <View style={{ flex: 1, backgroundColor: C.page }}>
      <ScrollView ref={scroll} contentContainerStyle={{ paddingTop: insets.top + 10, paddingBottom: insets.bottom + 40, gap: 18 }} showsVerticalScrollIndicator={false}>
        <FadeIn style={[styles.between, { paddingHorizontal: 20 }]}>
          <RoundButton icon="chevron-back" label="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/profile'))} />
          {trip.data ? (
            <PressableScale
              onPress={() =>
                Share.share({ message: `My trip to ${trip.data?.destination.name} — saved with Romoa` }).catch(() => undefined)
              }
              style={styles.share}
            >
              <T size={14} weight="700">
                Share trip
              </T>
            </PressableScale>
          ) : null}
        </FadeIn>
        {!ready || trip.loading ? (
          <Loading />
        ) : trip.data ? (
          <Timeline key={trip.data.id} trip={trip.data} chips={
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: 20 }}>
            {trips.map((t) => (
              <Chip
                key={t.id}
                label={tripLabel(t)}
                tone="blue"
                on={t.id === tripId}
                onPress={() => {
                  smooth();
                  setTripId(t.id);
                }}
              />
            ))}
          </ScrollView>
          } />
        ) : (
          <View style={{ paddingHorizontal: 20 }}>
            <T color={C.muted}>Plan a trip first. Memories are saved day by day as you go.</T>
          </View>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  share: { height: 44, paddingHorizontal: 14, borderRadius: 22, borderWidth: 1, borderColor: C.line, backgroundColor: C.white, justifyContent: 'center' },
  coverCard: { height: 220, borderRadius: 26, overflow: 'hidden', backgroundColor: '#7C3AED' },
  coverShade: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 140 },
  coverText: { position: 'absolute', left: 18, right: 18, bottom: 16, gap: 4 },
  dayDot: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  dayLine: { flex: 1, width: 2, backgroundColor: C.edge, marginTop: 4 },
  memory: { borderRadius: 20, backgroundColor: C.white, borderWidth: 1, borderColor: C.line, overflow: 'hidden' },
  collage: { height: 167, flexDirection: 'row', gap: 3 },
  big: { flex: 2 },
  more: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(15,23,42,0.45)', alignItems: 'center', justifyContent: 'center' },
  saveCta: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 18, borderWidth: 2, borderStyle: 'dashed', borderColor: '#FCD34D', backgroundColor: '#FFFBEB' },
  saveIcon: { width: 40, height: 40, borderRadius: 13, backgroundColor: '#F59E0B', alignItems: 'center', justifyContent: 'center' },
  later: { padding: 12, borderRadius: 16, backgroundColor: '#F1F5F9' },
  rate: { padding: 14, borderRadius: 20, backgroundColor: C.white, borderWidth: 1, borderColor: C.line, gap: 10 },
  rateArt: { width: 44, height: 44, borderRadius: 14 },
  star: { height: 44, borderRadius: 12, borderWidth: 1, borderColor: C.line, backgroundColor: '#F8FAFC', alignItems: 'center', justifyContent: 'center' },
  starOn: { borderColor: C.ink, backgroundColor: C.ink },
});

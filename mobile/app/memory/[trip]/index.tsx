import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';

import { api, errorMessage, mediaUrl } from '../../../src/api';
import { dialog } from '../../../src/dialog';
import { dateRange } from '../../../src/kit';
import { dayTitle } from '../../../src/plan';
import { useTrips } from '../../../src/trips';
import type { Memory, TripDetail } from '../../../src/types';
import { BottomBar, Button, C, ErrorState, FadeIn, H1, Loading, PressableScale, RoundButton, Screen, T, haptic, useToast } from '../../../src/ui';
import { useAsync } from '../../../src/useAsync';

/** After the trip: go through each day, then save the whole trip to Memories. */
export default function SaveTrip() {
  const { trip: tripId } = useLocalSearchParams<{ trip: string }>();
  const { refresh } = useTrips();
  const toast = useToast();
  const [saving, setSaving] = useState(false);

  const data = useAsync(async () => {
    const [trip, memories] = await Promise.all([api.trip(tripId), api.memories(tripId)]);
    return { trip, memories };
  }, [tripId]);

  // Coming back from a day: show what was just added.
  useFocusEffect(
    useCallback(() => {
      data.reload(true);
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []),
  );

  if (data.error && !data.data) return <ErrorState message={errorMessage(data.error)} onRetry={() => data.reload()} />;
  if (!data.data) return <Loading />;
  const { trip, memories } = data.data as { trip: TripDetail; memories: Memory[] };
  const byDay = new Map(memories.map((m) => [m.day, m]));
  const filled = memories.filter((m) => m.photos.length || m.story.trim()).length;
  const saved = !!trip.memory_saved_at;

  const save = async () => {
    setSaving(true);
    try {
      await api.saveTripMemory(trip.id);
      haptic.success();
      refresh().catch(() => undefined);
      data.reload(true);
      dialog(
        'Saved to Memories',
        `Your trip to ${trip.destination.name} is in Memories. You can still add photos to any day.`,
        [{ text: 'Open Memories', onPress: () => router.replace('/memories') }, { text: 'Done', style: 'cancel' }],
        'images-outline',
      );
    } catch (e) {
      toast(errorMessage(e), 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: C.page }}>
      <Screen background={C.page} bottomSpace={150}>
        <View style={styles.pad}>
          <FadeIn style={{ gap: 12 }}>
            <RoundButton icon="chevron-back" label="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
            <T size={12} weight="700" color={C.faint} style={{ letterSpacing: 1 }}>
              YOUR TRIP IS OVER
            </T>
            <H1>Save your trip</H1>
            <T color={C.muted} style={{ marginTop: -6 }}>
              {[trip.destination.name, trip.start_date && trip.end_date ? dateRange(trip.start_date, trip.end_date) : null, `${trip.day_count} days`].filter(Boolean).join(' · ')}
            </T>
          </FadeIn>

          {saved ? (
            <FadeIn style={styles.savedNote}>
              <Ionicons name="checkmark-circle" size={20} color={C.green} />
              <T size={14} color="#14532D" style={{ flex: 1 }}>
                This trip is in Memories. Add more to any day whenever you like.
              </T>
            </FadeIn>
          ) : (
            <FadeIn style={styles.hint}>
              <T size={14} color={C.body} style={{ lineHeight: 20 }}>
                Add photos and a few words to the days you want to remember, then save the whole trip at once.
              </T>
            </FadeIn>
          )}

          <FadeIn index={1} style={{ gap: 8 }}>
            <View style={styles.between}>
              <T size={12} weight="700" color={C.faint} style={{ letterSpacing: 1 }}>
                DAY BY DAY
              </T>
              <T size={12} weight="700" color={filled ? C.green : C.faint}>
                {filled} of {trip.day_count} days added
              </T>
            </View>
            <View style={styles.card}>
              {Array.from({ length: trip.day_count }, (_, d) => {
                const m = byDay.get(d);
                const cover = m?.photos.find((p) => p.is_cover) ?? m?.photos[0];
                const count = m?.photos.length ?? 0;
                const words = !!m?.story.trim();
                const status = m ? [count ? `${count} photo${count === 1 ? '' : 's'}` : null, words ? 'words added' : null].filter(Boolean).join(' · ') || 'Started' : 'Nothing yet';
                const things = trip.items.filter((i) => i.day === d).length;
                return (
                  <PressableScale
                    key={d}
                    accessibilityRole="button"
                    accessibilityLabel={`Day ${d + 1}, ${status}`}
                    onPress={() => router.push({ pathname: '/memory/[trip]/[day]', params: { trip: trip.id, day: String(d) } })}
                    style={[styles.day, d === trip.day_count - 1 && { borderBottomWidth: 0 }]}
                  >
                    {cover ? (
                      <Image source={{ uri: mediaUrl(cover.url) }} style={styles.thumb} />
                    ) : (
                      <View style={[styles.thumb, styles.thumbEmpty]}>
                        <Ionicons name="image-outline" size={18} color={C.slate} />
                      </View>
                    )}
                    <View style={{ flex: 1, gap: 2 }}>
                      <T size={15} weight="700">
                        Day {d + 1} · {dayTitle(trip, d)}
                      </T>
                      <T size={12} color={m ? C.green : C.faint}>
                        {status}
                        {things ? ` · ${things} planned` : ''}
                      </T>
                    </View>
                    <Ionicons name="chevron-forward" size={18} color={C.slate} />
                  </PressableScale>
                );
              })}
            </View>
          </FadeIn>
        </View>
      </Screen>
      {saved ? (
        <BottomBar>
          <Button title="Open Memories" icon="images-outline" onPress={() => router.replace('/memories')} style={{ flex: 1 }} />
        </BottomBar>
      ) : (
        <BottomBar>
          <View style={{ flex: 1, gap: 6 }}>
            <Button title="Save to Memories" icon="bookmark-outline" loading={saving} disabled={!filled} onPress={save} />
            {!filled ? (
              <T size={12} color={C.faint} style={{ textAlign: 'center' }}>
                Add a photo or a few words to at least one day first.
              </T>
            ) : null}
          </View>
        </BottomBar>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  pad: { paddingHorizontal: 20, gap: 20 },
  between: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  hint: { padding: 14, borderRadius: 16, backgroundColor: C.white, borderWidth: 1, borderColor: C.line },
  savedNote: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14, borderRadius: 16, backgroundColor: C.greenSoft },
  card: { borderRadius: 18, backgroundColor: C.white, borderWidth: 1, borderColor: C.line, paddingHorizontal: 14 },
  day: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: C.line },
  thumb: { width: 48, height: 48, borderRadius: 10 },
  thumbEmpty: { backgroundColor: C.bg, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: C.line },
});

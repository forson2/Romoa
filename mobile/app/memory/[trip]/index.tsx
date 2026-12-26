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
import { BottomBar, Button, C, ErrorState, FadeIn, Loading, PressableScale, RoundButton, Screen, T, haptic, useToast } from '../../../src/ui';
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
  const doneCount = trip.items.filter((i) => i.done).length;
  const photos = memories.flatMap((m) => m.photos.map((p) => ({ ...p, day: m.day })));
  const moments = trip.items.filter((i) => i.done).sort((a, b) => a.day - b.day || a.at.localeCompare(b.at));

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
          <FadeIn style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <RoundButton icon="chevron-back" label="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
            <T size={15} weight="700">
              Save your trip
            </T>
            <View style={{ width: 44 }} />
          </FadeIn>

          <FadeIn index={1} style={styles.hero}>
            <T size={12} weight="700" color="#7A4B00" style={{ letterSpacing: 1.4 }}>
              {saved ? 'SAVED TO YOUR MEMORIES' : `TRIP COMPLETE · ${trip.day_count} ${trip.day_count === 1 ? 'DAY' : 'DAYS'} · ${doneCount} OF ${trip.items.length} DONE`}
            </T>
            <T size={24} weight="800" style={{ lineHeight: 29, letterSpacing: -0.5 }}>
              {[trip.destination.name, trip.start_date && trip.end_date ? dateRange(trip.start_date, trip.end_date) : null].filter(Boolean).join(' · ')}
            </T>
            <T size={13} color="#33415C" style={{ lineHeight: 19 }}>
              {saved ? 'This trip is in Memories. Add more to any day whenever you like.' : 'Your trip is over. Save it with photos and a few words, so you can look back on it any time.'}
            </T>
          </FadeIn>

          <FadeIn index={2} style={{ gap: 10 }}>
            <View style={styles.between}>
              <T size={20} weight="800" style={{ letterSpacing: -0.4 }}>
                Photos
              </T>
              <T size={13} color={C.body}>
                {photos.length} {photos.length === 1 ? 'photo' : 'photos'}
              </T>
            </View>
            <View style={styles.grid}>
              {photos.slice(0, 8).map((p) => (
                <PressableScale key={p.id} onPress={() => router.push({ pathname: '/memory/[trip]/[day]', params: { trip: trip.id, day: String(p.day) } })} outerStyle={styles.cellOuter} style={styles.cell}>
                  <Image source={{ uri: mediaUrl(p.url) }} style={StyleSheet.absoluteFill} />
                  <View style={styles.cellTag}>
                    <T size={10} weight="700" color={C.white}>
                      Day {p.day + 1}
                    </T>
                  </View>
                  {p.is_cover ? (
                    <View style={styles.coverTag}>
                      <T size={10} weight="800" color={C.ink}>
                        Cover
                      </T>
                    </View>
                  ) : null}
                </PressableScale>
              ))}
              <PressableScale
                onPress={() => router.push({ pathname: '/memory/[trip]/[day]', params: { trip: trip.id, day: '0' } })}
                accessibilityRole="button"
                accessibilityLabel="Add photos"
                outerStyle={styles.cellOuter}
                style={[styles.cell, styles.addCell]}
              >
                <Ionicons name="camera-outline" size={22} color={C.primary} />
                <T size={12} weight="700" color={C.primary}>
                  Add photos
                </T>
              </PressableScale>
            </View>
          </FadeIn>

          {moments.length ? (
            <FadeIn index={3} style={{ gap: 10 }}>
              <View style={{ gap: 2 }}>
                <T size={20} weight="800" style={{ letterSpacing: -0.4 }}>
                  Moments from your trip
                </T>
                <T size={13} color={C.body}>
                  Add a note or a photo to any plan you did
                </T>
              </View>
              {moments.slice(0, 8).map((it) => (
                <PressableScale key={it.id} onPress={() => router.push({ pathname: '/memory/[trip]/[day]', params: { trip: trip.id, day: String(it.day) } })} style={styles.moment}>
                  <View style={styles.momentTick}>
                    <Ionicons name="checkmark" size={14} color={C.white} />
                  </View>
                  <View style={{ width: 48, gap: 1 }}>
                    <T size={11} weight="700" color={C.faint}>
                      Day {it.day + 1}
                    </T>
                    <T size={13} weight="700">
                      {it.at.slice(0, 5)}
                    </T>
                  </View>
                  <View style={{ flex: 1, gap: 2 }}>
                    <T size={14} weight="700" lines={1}>
                      {it.title}
                    </T>
                    <T size={12} color={it.memory_note ? C.green : C.faint} lines={1}>
                      {it.memory_note || 'No note yet'}
                    </T>
                  </View>
                  <T size={13} weight="700" color={C.primary}>
                    {it.memory_note ? 'Edit' : 'Add'}
                  </T>
                </PressableScale>
              ))}
            </FadeIn>
          ) : null}

          <FadeIn index={4} style={{ gap: 8 }}>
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
  hero: { padding: 18, borderRadius: 16, backgroundColor: '#FFF4CC', borderWidth: 1, borderColor: '#FFD966', gap: 6 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  cellOuter: { width: '31.5%' },
  cell: { width: '100%', aspectRatio: 1, borderRadius: 16, overflow: 'hidden', backgroundColor: C.soft },
  addCell: { backgroundColor: C.white, borderWidth: 1.5, borderStyle: 'dashed', borderColor: C.slate, alignItems: 'center', justifyContent: 'center', gap: 4 },
  cellTag: { position: 'absolute', left: 6, bottom: 6, paddingHorizontal: 6, paddingVertical: 2, borderRadius: 7, backgroundColor: 'rgba(15,23,42,0.5)' },
  coverTag: { position: 'absolute', top: 6, left: 6, paddingHorizontal: 6, height: 22, justifyContent: 'center', borderRadius: 7, backgroundColor: '#FFFFFF' },
  moment: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 18, backgroundColor: C.white, borderWidth: 1, borderColor: C.line },
  momentTick: { width: 24, height: 24, borderRadius: 8, backgroundColor: C.green, alignItems: 'center', justifyContent: 'center' },
  between: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  hint: { padding: 14, borderRadius: 16, backgroundColor: C.white, borderWidth: 1, borderColor: C.line },
  savedNote: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14, borderRadius: 16, backgroundColor: C.greenSoft },
  card: { borderRadius: 18, backgroundColor: C.white, borderWidth: 1, borderColor: C.line, paddingHorizontal: 14 },
  day: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: C.line },
  thumb: { width: 48, height: 48, borderRadius: 10 },
  thumbEmpty: { backgroundColor: C.bg, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: C.line },
});

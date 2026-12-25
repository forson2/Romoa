import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Image, Keyboard, ScrollView, StyleSheet, TextInput, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { api, errorMessage, mediaUrl } from '../../../src/api';
import { hhmm } from '../../../src/format';
import { dayTitle } from '../../../src/plan';
import { useTrips } from '../../../src/trips';
import type { Mood, TripDetail, Visibility } from '../../../src/types';
import { C, ErrorState, FadeIn, Loading, PressableScale, RoundButton, T, haptic, smooth, useToast } from '../../../src/ui';
import { useAsync } from '../../../src/useAsync';

const MAX_PHOTOS = 12;
const MOODS: { key: Exclude<Mood, ''>; label: string }[] = [
  { key: 'amazing', label: '🤩 Amazing' },
  { key: 'happy', label: '😊 Happy' },
  { key: 'calm', label: '😌 Calm' },
  { key: 'tired', label: '😴 Tiring' },
  { key: 'mixed', label: '🌦 Mixed' },
];
const WHO: { key: Visibility; label: string; sub: string }[] = [
  { key: 'me', label: 'Only me', sub: 'Private to your account' },
  { key: 'trip', label: 'People on this trip', sub: 'For when your travel partner joins your trip' },
  { key: 'tip', label: 'Share a tip with travellers', sub: 'Your words (not photos) can help others' },
];

interface Pic {
  key: string;
  id: number | null; // null while uploading
  uri: string;
  item: number | null; // the moment (plan item) it belongs to
  failed?: boolean;
}

const mimeOf = (a: ImagePicker.ImagePickerAsset): 'image/jpeg' | 'image/png' | 'image/webp' =>
  a.mimeType === 'image/png' ? 'image/png' : a.mimeType === 'image/webp' ? 'image/webp' : 'image/jpeg';

export default function SaveMemory() {
  const params = useLocalSearchParams<{ trip: string; day: string }>();
  const tripId = params.trip;
  const day = Number(params.day ?? 0);
  const { current, apply } = useTrips();
  const toast = useToast();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();

  const data = useAsync(async () => {
    const [trip, memories] = await Promise.all([current?.id === tripId ? Promise.resolve(current) : api.trip(tripId), api.memories(tripId)]);
    return { trip: trip as TripDetail, memory: memories.find((m) => m.day === day) ?? null };
  }, [tripId, day]);

  const [ready, setReady] = useState(false);
  const [pics, setPics] = useState<Pic[]>([]);
  const [cover, setCover] = useState<string | null>(null);
  const [mood, setMood] = useState<Mood>('');
  const [story, setStory] = useState('');
  const [who, setWho] = useState<Visibility>('me');
  const [notes, setNotes] = useState<Record<number, string>>({});
  const [open, setOpen] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);

  // Fill the form from the saved memory (editing) once it has loaded.
  useEffect(() => {
    if (!data.data || ready) return;
    const m = data.data.memory;
    const items = data.data.trip.items.filter((i) => i.day === day);
    setNotes(Object.fromEntries(items.map((i) => [i.id, i.memory_note])));
    if (m) {
      setPics(m.photos.map((p) => ({ key: `p${p.id}`, id: p.id, uri: mediaUrl(p.url), item: p.plan_item_id })));
      setCover(m.photos.find((p) => p.is_cover) ? `p${m.photos.find((p) => p.is_cover)?.id}` : null);
      setMood(m.mood);
      setStory(m.story);
      setWho(m.visibility);
    }
    setReady(true);
  }, [data.data, ready, day]);

  const items = useMemo(() => (data.data ? data.data.trip.items.filter((i) => i.day === day) : []), [data.data, day]);
  const doneCount = items.filter((i) => i.done).length;
  const uploading = pics.some((p) => p.id == null && !p.failed);

  const upload = async (assets: ImagePicker.ImagePickerAsset[], item: number | null) => {
    const fresh: Pic[] = assets.map((a, i) => ({ key: `n${Date.now()}-${i}`, id: null, uri: a.uri, item }));
    smooth();
    setPics((list) => [...list, ...fresh]);
    await Promise.all(
      assets.map(async (a, i) => {
        const key = fresh[i].key;
        try {
          if (!a.base64) throw new Error('no data');
          const out = await api.uploadPhoto(a.base64, mimeOf(a));
          setPics((list) => list.map((p) => (p.key === key ? { ...p, id: out.id } : p)));
        } catch (e) {
          setPics((list) => list.map((p) => (p.key === key ? { ...p, failed: true } : p)));
          toast(errorMessage(e), 'error');
        }
      }),
    );
  };

  const pick = async (item: number | null = null) => {
    const room = MAX_PHOTOS - pics.length;
    if (room <= 0) {
      toast(`A memory can have up to ${MAX_PHOTOS} photos.`, 'info');
      return;
    }
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      toast('Allow access to your photos to add them.', 'error');
      return;
    }
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsMultipleSelection: item == null,
      selectionLimit: item == null ? room : 1,
      quality: 0.6,
      base64: true,
    });
    if (res.canceled || !res.assets?.length) return;
    haptic.firm();
    await upload(res.assets.slice(0, room), item);
  };

  const remove = (key: string) => {
    haptic.select();
    smooth();
    setPics((list) => list.filter((p) => p.key !== key));
    if (cover === key) setCover(null);
  };

  const save = async () => {
    if (!data.data) return;
    if (uploading) {
      toast('Wait for the photos to finish uploading.', 'info');
      return;
    }
    setSaving(true);
    try {
      const good = pics.filter((p) => p.id != null);
      const coverPic = good.find((p) => p.key === cover) ?? good[0];
      // Notes on moments live on the plan items.
      let trip = data.data.trip;
      for (const it of items) {
        const note = (notes[it.id] ?? '').trim();
        if (note !== it.memory_note) trip = await api.updatePlanItem(tripId, it.id, { memory_note: note });
      }
      if (trip !== data.data.trip && current?.id === tripId) apply(trip);
      await api.saveMemory(tripId, day, {
        mood,
        story: story.trim(),
        visibility: who,
        photo_ids: good.map((p) => p.id as number),
        cover_photo_id: coverPic?.id ?? null,
        moment_photos: Object.fromEntries(good.filter((p) => p.item != null).map((p) => [p.id as number, p.item as number])),
      });
      haptic.success();
      toast('Memory saved');
      Keyboard.dismiss();
      if (router.canGoBack()) router.back();
      else router.replace({ pathname: '/memories', params: { trip: tripId } });
    } catch (e) {
      toast(errorMessage(e), 'error');
    } finally {
      setSaving(false);
    }
  };

  if (data.loading) return <Loading />;
  if (data.error || !data.data) {
    return (
      <View style={{ flex: 1, paddingTop: insets.top, backgroundColor: C.page }}>
        <View style={{ padding: 20 }}>
          <RoundButton icon="chevron-back" label="Back" onPress={() => router.back()} />
        </View>
        <ErrorState message={data.error?.message ?? 'Trip not found.'} onRetry={() => data.reload()} />
      </View>
    );
  }
  const trip = data.data.trip;
  const tile = (width - 40 - 16) / 3;

  return (
    <View style={{ flex: 1, backgroundColor: C.page }}>
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + 10, paddingBottom: insets.bottom + 120, gap: 20 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <FadeIn style={[styles.between, { paddingHorizontal: 20 }]}>
          <RoundButton icon="chevron-back" label="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
          <T size={15} weight="700">
            {data.data.memory ? 'Edit memory' : 'New memory'}
          </T>
          <View style={{ width: 44 }} />
        </FadeIn>

        <FadeIn index={1} style={{ marginHorizontal: 20 }}>
          <LinearGradient colors={['#FDE68A', '#F59E0B', '#D97706']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.hero}>
            <View style={styles.heroCircle} />
            <T size={12} weight="700" color="#78350F" style={{ letterSpacing: 0.6 }}>
              DAY {day + 1}
              {items.length ? ` · ${doneCount} OF ${items.length} DONE` : ''}
            </T>
            <T size={24} weight="700" color={C.white} style={{ letterSpacing: -0.5, lineHeight: 29 }}>
              {dayTitle(trip, day)} in {trip.destination.name}
            </T>
            <T size={13} color="#FFFBEB">
              Save the day with photos and a few words, so you can look back on it.
            </T>
          </LinearGradient>
        </FadeIn>

        <FadeIn index={2} style={{ paddingHorizontal: 20, gap: 10 }}>
          <View style={styles.between}>
            <T size={18} weight="700">
              Photos
            </T>
            <T size={13} color={C.muted}>
              {pics.length} of {MAX_PHOTOS}
            </T>
          </View>
          <View style={styles.grid}>
            {pics.map((p) => {
              const isCover = cover ? cover === p.key : pics[0]?.key === p.key;
              return (
                <View key={p.key} style={[styles.pic, { width: tile, height: tile }]}>
                  <Image source={{ uri: p.uri }} style={StyleSheet.absoluteFill} resizeMode="cover" accessibilityIgnoresInvertColors />
                  {p.id == null && !p.failed ? (
                    <View style={styles.picOverlay}>
                      <ActivityIndicator color={C.white} />
                    </View>
                  ) : null}
                  {p.failed ? (
                    <View style={[styles.picOverlay, { backgroundColor: 'rgba(185,28,28,0.6)' }]}>
                      <T size={11} weight="700" color={C.white}>
                        Didn’t upload
                      </T>
                    </View>
                  ) : null}
                  <PressableScale haptic="select" onPress={() => setCover(p.key)} accessibilityLabel={isCover ? 'Cover photo' : 'Make this the cover photo'} style={[styles.cover, isCover ? styles.coverOn : null]}>
                    <T size={10} weight="700" color={isCover ? '#78350F' : C.ink}>
                      {isCover ? '★ Cover' : 'Cover'}
                    </T>
                  </PressableScale>
                  <PressableScale onPress={() => remove(p.key)} accessibilityLabel="Remove photo" style={styles.x}>
                    <Ionicons name="close" size={14} color={C.ink} />
                  </PressableScale>
                  {p.item != null ? (
                    <View style={styles.picTag}>
                      <T size={10} weight="700" color={C.white} lines={1}>
                        {items.find((i) => i.id === p.item)?.title ?? 'Moment'}
                      </T>
                    </View>
                  ) : null}
                </View>
              );
            })}
            {pics.length < MAX_PHOTOS ? (
              <PressableScale onPress={() => pick(null)} accessibilityLabel="Add photos" style={[styles.addPic, { width: tile, height: tile }]}>
                <Ionicons name="camera-outline" size={24} color={C.primary} />
                <T size={12} weight="700" color={C.primary}>
                  Add photos
                </T>
              </PressableScale>
            ) : null}
          </View>
        </FadeIn>

        <FadeIn index={3} style={{ paddingHorizontal: 20, gap: 10 }}>
          <T size={18} weight="700">
            How was today?
          </T>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            {MOODS.map((m) => (
              <PressableScale
                key={m.key}
                haptic="select"
                onPress={() => setMood(mood === m.key ? '' : m.key)}
                accessibilityState={{ selected: mood === m.key }}
                style={[styles.mood, mood === m.key ? styles.moodOn : null]}
              >
                <T size={14} weight="700" color={mood === m.key ? C.amberInk : C.ink}>
                  {m.label}
                </T>
              </PressableScale>
            ))}
          </ScrollView>
          <TextInput
            value={story}
            onChangeText={(t) => setStory(t.slice(0, 2000))}
            multiline
            placeholder="What happened today? The best moment, something funny, what the kids loved…"
            placeholderTextColor={C.faint}
            accessibilityLabel="What happened today"
            style={styles.story}
          />
          <T size={12} color={C.faint} style={{ alignSelf: 'flex-end' }}>
            {story.length} / 2000
          </T>
        </FadeIn>

        {items.length ? (
          <FadeIn index={4} style={{ paddingHorizontal: 20, gap: 10 }}>
            <View>
              <T size={18} weight="700">
                Moments from your plan
              </T>
              <T size={13} color={C.muted}>
                Add a note or a photo to any of today’s plans
              </T>
            </View>
            {items.map((it) => {
              const isOpen = open === it.id;
              const note = notes[it.id] ?? '';
              const photoCount = pics.filter((p) => p.item === it.id).length;
              const bits = [note ? `“${note}”` : null, photoCount ? `${photoCount} photo${photoCount > 1 ? 's' : ''}` : null].filter(Boolean);
              return (
                <View key={it.id} style={[styles.moment, isOpen ? { borderColor: '#93C5FD' } : null]}>
                  <PressableScale
                    haptic="select"
                    scaleTo={0.99}
                    onPress={() => {
                      smooth();
                      setOpen(isOpen ? null : it.id);
                    }}
                    style={styles.momentHead}
                  >
                    <View style={[styles.tick, it.done ? null : { backgroundColor: C.edge }]}>
                      <Ionicons name={it.done ? 'checkmark' : 'ellipse-outline'} size={14} color={C.white} />
                    </View>
                    <T size={13} weight="700" color={C.primary} style={{ width: 42 }}>
                      {hhmm(it.at)}
                    </T>
                    <View style={{ flex: 1 }}>
                      <T size={14} weight="700">
                        {it.title}
                      </T>
                      <T size={12} color={bits.length ? C.ink : C.faint} lines={1}>
                        {bits.length ? bits.join(' · ') : it.done ? 'Done · tap to add a note or photo' : 'Not ticked off · you can still add to it'}
                      </T>
                    </View>
                    {isOpen ? null : (
                      <T size={13} weight="700" color={C.primary}>
                        {bits.length ? 'Edit' : '+ Add'}
                      </T>
                    )}
                  </PressableScale>
                  {isOpen ? (
                    <View style={{ paddingHorizontal: 12, paddingBottom: 12, gap: 8 }}>
                      <TextInput
                        value={note}
                        onChangeText={(t) => setNotes({ ...notes, [it.id]: t.slice(0, 500) })}
                        placeholder="A note about this moment"
                        placeholderTextColor={C.faint}
                        accessibilityLabel={`Note about ${it.title}`}
                        style={styles.noteInput}
                      />
                      <View style={{ flexDirection: 'row', gap: 8 }}>
                        <PressableScale outerStyle={{ flex: 1 }} onPress={() => pick(it.id)} style={[styles.smallBtn, { backgroundColor: C.soft }]}>
                          <Ionicons name="camera-outline" size={15} color={C.primary} />
                          <T size={13} weight="700" color={C.primary}>
                            {photoCount ? '+ Another photo' : '+ Photo'}
                          </T>
                        </PressableScale>
                        <PressableScale
                          outerStyle={{ flex: 1 }}
                          onPress={() => {
                            smooth();
                            setOpen(null);
                            Keyboard.dismiss();
                          }}
                          style={[styles.smallBtn, { backgroundColor: C.ink }]}
                        >
                          <T size={13} weight="700" color={C.white}>
                            Done
                          </T>
                        </PressableScale>
                      </View>
                    </View>
                  ) : null}
                </View>
              );
            })}
          </FadeIn>
        ) : null}

        <FadeIn index={5} style={{ paddingHorizontal: 20, gap: 8 }}>
          <T size={18} weight="700">
            Who can see it
          </T>
          {WHO.map((w) => {
            const on = who === w.key;
            return (
              <PressableScale key={w.key} haptic="select" onPress={() => setWho(w.key)} accessibilityRole="radio" accessibilityState={{ checked: on }} style={[styles.who, on ? { borderColor: C.primary } : null]}>
                <View style={[styles.radio, on ? { borderColor: C.primary } : null]}>{on ? <View style={styles.radioDot} /> : null}</View>
                <View style={{ flex: 1 }}>
                  <T size={14} weight="700">
                    {w.label}
                  </T>
                  <T size={12} color={C.muted}>
                    {w.sub}
                  </T>
                </View>
              </PressableScale>
            );
          })}
        </FadeIn>
      </ScrollView>

      <View style={[styles.bottom, { paddingBottom: insets.bottom + 12 }]}>
        <PressableScale outerStyle={{ flex: 1 }} onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} style={styles.later}>
          <T size={15} weight="700">
            Later
          </T>
        </PressableScale>
        <PressableScale outerStyle={{ flex: 2 }} haptic="firm" onPress={save} disabled={saving} style={styles.saveBtn}>
          {saving ? <ActivityIndicator color={C.white} /> : null}
          <T size={15} weight="700" color={C.white}>
            {saving ? 'Saving…' : uploading ? 'Uploading photos…' : 'Save memory'}
          </T>
        </PressableScale>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  hero: { borderRadius: 24, padding: 18, gap: 6, overflow: 'hidden' },
  heroCircle: { position: 'absolute', width: 180, height: 180, borderRadius: 90, right: -60, top: -70, backgroundColor: 'rgba(255,255,255,0.2)' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  pic: { borderRadius: 16, overflow: 'hidden', backgroundColor: C.line },
  picOverlay: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(15,23,42,0.35)', alignItems: 'center', justifyContent: 'center' },
  cover: { position: 'absolute', top: 6, left: 6, height: 22, paddingHorizontal: 6, borderRadius: 7, backgroundColor: 'rgba(255,255,255,0.88)', justifyContent: 'center' },
  coverOn: { backgroundColor: '#FDE68A' },
  x: { position: 'absolute', top: 6, right: 6, width: 22, height: 22, borderRadius: 11, backgroundColor: 'rgba(255,255,255,0.92)', alignItems: 'center', justifyContent: 'center' },
  picTag: { position: 'absolute', left: 6, right: 6, bottom: 6, paddingHorizontal: 6, paddingVertical: 2, borderRadius: 7, backgroundColor: 'rgba(15,23,42,0.55)' },
  addPic: { borderRadius: 16, borderWidth: 2, borderStyle: 'dashed', borderColor: '#93C5FD', backgroundColor: C.soft, alignItems: 'center', justifyContent: 'center', gap: 4 },
  mood: { height: 40, paddingHorizontal: 12, borderRadius: 20, borderWidth: 1, borderColor: C.line, backgroundColor: C.white, justifyContent: 'center' },
  moodOn: { backgroundColor: C.amberSoft, borderColor: '#F59E0B' },
  story: { minHeight: 120, borderRadius: 16, borderWidth: 1.5, borderColor: C.edge, backgroundColor: C.white, padding: 14, fontSize: 15, lineHeight: 22, color: C.ink, textAlignVertical: 'top' },
  moment: { borderRadius: 18, backgroundColor: C.white, borderWidth: 1, borderColor: C.line, overflow: 'hidden' },
  momentHead: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12 },
  tick: { width: 24, height: 24, borderRadius: 8, backgroundColor: C.green, alignItems: 'center', justifyContent: 'center' },
  noteInput: { height: 44, borderRadius: 12, borderWidth: 1.5, borderColor: C.edge, paddingHorizontal: 12, fontSize: 14, color: C.ink },
  smallBtn: { height: 40, borderRadius: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  who: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 16, borderWidth: 2, borderColor: C.line, backgroundColor: C.white },
  radio: { width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: C.edge, alignItems: 'center', justifyContent: 'center' },
  radioDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: C.primary },
  bottom: { position: 'absolute', left: 0, right: 0, bottom: 0, flexDirection: 'row', gap: 10, paddingHorizontal: 20, paddingTop: 12, backgroundColor: 'rgba(255,255,255,0.97)', borderTopWidth: 1, borderTopColor: C.line },
  later: { height: 54, borderRadius: 16, borderWidth: 1.5, borderColor: C.edge, alignItems: 'center', justifyContent: 'center' },
  saveBtn: { height: 54, borderRadius: 16, backgroundColor: C.primary, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
});

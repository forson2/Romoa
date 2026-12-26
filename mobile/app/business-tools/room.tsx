import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';

import { api, errorMessage, mediaUrl } from '../../src/api';
import { cash } from '../../src/business';
import { dialog } from '../../src/dialog';
import { H as C } from '../../src/host';
import { BackRow, FootBar, HButton, HCard, HChip, HField, INK3, KeyboardPage, Label, StepLine, goBack, hostPad, pickPhoto } from '../../src/hostKit';
import { PlanSheet } from '../../src/plan';
import type { Need, Room, RoomAmenity, StayDetail } from '../../src/types';
import { ErrorState, FadeIn, PressableScale, Screen, Skeleton, T, haptic, smooth, useToast } from '../../src/ui';

const AMENITIES: [RoomAmenity, string][] = [
  ['wifi', 'Wi-Fi'],
  ['ac', 'Air conditioning'],
  ['cot', 'Baby cot'],
  ['kitchen', 'Kitchenette'],
  ['balcony', 'Balcony'],
  ['tv', 'TV'],
  ['desk', 'Work desk'],
  ['bath', 'Private bathroom'],
];
const NEEDS: [Need, string][] = [
  ['kids', 'Kid friendly'],
  ['halal', 'Halal food'],
  ['quiet', 'Quiet & calm'],
  ['stepfree', 'Step-free'],
  ['pets', 'Pet friendly'],
  ['solo', 'Good for solo women'],
  ['vegan', 'Vegan food'],
  ['gluten', 'Gluten-free food'],
  ['photo', 'Photo spot'],
];
const TINTS = ['#D7E6E9', '#E4E9DA', '#EFE6D8', '#D9E3EF'];

type Draft = { name: string; description: string; sleeps: number; units: number; price: number; weekend: number; amenities: RoomAmenity[]; needs: Need[] };

const same = (a: Draft, b: Draft) => JSON.stringify({ ...a, amenities: [...a.amenities].sort(), needs: [...a.needs].sort() }) === JSON.stringify({ ...b, amenities: [...b.amenities].sort(), needs: [...b.needs].sort() });

/** Edit one room type, or add a new one when no room is given. */
export default function EditRoom() {
  const { listing, id } = useLocalSearchParams<{ listing: string; id?: string }>();
  const toast = useToast();
  const [stay, setStay] = useState<StayDetail | null>(null);
  const [room, setRoom] = useState<Room | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [start, setStart] = useState<Draft | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [preview, setPreview] = useState(false);

  const show = useCallback((s: StayDetail, r: Room | null) => {
    const d: Draft = r
      ? { name: r.name, description: r.description, sleeps: r.sleeps, units: r.units, price: r.price_cents, weekend: s.weekend_pct ?? 0, amenities: r.amenities ?? [], needs: r.needs ?? [] }
      : { name: '', description: '', sleeps: 2, units: 1, price: s.rooms[0]?.price_cents ?? 8000, weekend: s.weekend_pct ?? 0, amenities: [], needs: s.needs_supported };
    setStay(s);
    setRoom(r);
    setDraft(d);
    setStart(d);
  }, []);
  const load = useCallback(async () => {
    setError(null);
    try {
      const s = await api.biz.listing(listing);
      const r = id ? s.rooms.find((x) => x.id === id) : null;
      if (id && !r) return setError('This room is not on your list any more.');
      show(s, r ?? null);
    } catch (e) {
      setError(errorMessage(e));
    }
  }, [listing, id, show]);
  useEffect(() => {
    load();
  }, [load]);

  if (!stay || !draft || !start)
    return (
      <Screen background={C.page} bottomSpace={60}>
        <View style={hostPad}>
          <BackRow title={id ? 'Room' : 'New room type'} home="/business/listings" />
          {error ? <ErrorState message={error} onRetry={load} /> : <Skeleton style={{ height: 480, borderRadius: 14 }} />}
        </View>
      </Screen>
    );

  const put = (patch: Partial<Draft>) => setDraft((d) => (d ? { ...d, ...patch } : d));
  const cur = stay.currency;
  const step = draft.price >= 100_000 ? 1000 : 500;
  const weekendPrice = Math.round((draft.price * (1 + draft.weekend / 100)) / 100) * 100;
  const dirty = !same(draft, start);
  const photos = room?.photos ?? [];
  const toggle = <K extends string>(list: K[], k: K) => (list.includes(k) ? list.filter((x) => x !== k) : [...list, k]);

  const save = async () => {
    if (draft.name.trim().length < 2) return toast('Give the room a name first', 'info');
    setSaving(true);
    try {
      const made = room ?? (await api.biz.addRoom(stay.id, { name: draft.name.trim(), sleeps: draft.sleeps, units: draft.units, price_cents: draft.price }));
      const next = await api.biz.updateRoom(stay.id, made.id, {
        name: draft.name.trim(),
        description: draft.description.trim(),
        sleeps: draft.sleeps,
        units: draft.units,
        price_cents: draft.price,
        amenities: draft.amenities,
        needs: draft.needs,
      });
      const s = draft.weekend !== start.weekend ? await api.biz.updateListing(stay.id, { weekend_pct: draft.weekend }) : stay;
      haptic.success();
      toast(room ? 'Saved' : 'Room added. Now add its photos.');
      show(s, next);
    } catch (e) {
      toast(errorMessage(e), 'error');
    } finally {
      setSaving(false);
    }
  };

  const addPhoto = async () => {
    if (!room) return toast('Save the room first, then add its photos', 'info');
    const p = await pickPhoto();
    if (p === 'denied') return toast('Allow photo access to add pictures', 'info');
    if (!p) return;
    setUploading(true);
    try {
      const next = await api.biz.uploadRoomPhoto(stay.id, room.id, p.data, p.type);
      haptic.firm();
      smooth();
      setRoom(next);
    } catch (e) {
      toast(errorMessage(e), 'error');
    } finally {
      setUploading(false);
    }
  };
  const removePhoto = (url: string) =>
    dialog('Remove this photo?', 'Travellers will no longer see it on this room.', [
      { text: 'Keep', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: async () => {
          if (!room) return;
          try {
            const next = await api.biz.removeRoomPhoto(stay.id, room.id, url);
            smooth();
            setRoom(next);
          } catch (e) {
            toast(errorMessage(e), 'error');
          }
        },
      },
    ]);
  const hide = async () => {
    if (!room) return;
    try {
      const next = await api.biz.updateRoom(stay.id, room.id, { is_active: !room.is_active });
      haptic.firm();
      setRoom(next);
      toast(next.is_active ? 'Guests can book this room again' : "Hidden. Guests can't book it for now.");
    } catch (e) {
      toast(errorMessage(e), 'error');
    }
  };
  const leave = () =>
    dirty
      ? dialog('Leave without saving?', 'Your changes to this room will be lost.', [
          { text: 'Stay', style: 'cancel' },
          { text: 'Leave', style: 'destructive', onPress: () => goBack('/business/listings') },
        ])
      : goBack('/business/listings');

  return (
    <KeyboardPage>
      <Screen background={C.page} bottomSpace={130}>
        <View style={hostPad}>
          <FadeIn style={styles.head}>
            <PressableScale onPress={leave} accessibilityRole="button" accessibilityLabel="Back" style={styles.round}>
              <Ionicons name="chevron-back" size={19} color={C.ink} />
            </PressableScale>
            <T size={15} weight="600" color={C.body} lines={1} style={{ flex: 1 }}>
              {room ? room.name : 'New room type'}
            </T>
            {room && !room.is_active ? (
              <T size={12.5} weight="600" color={INK3}>
                Hidden
              </T>
            ) : null}
          </FadeIn>

          <FadeIn index={1} style={{ gap: 8 }}>
            <Label right={photos.length ? 'The first one is the cover' : 'Add at least 3'}>{`Photos · ${photos.length}`}</Label>
            <View style={styles.photos}>
              <Slot uri={photos[0]} tint={TINTS[0]} big onHold={removePhoto} onEmpty={addPhoto} />
              <View style={styles.photoGrid}>
                {[1, 2, 3].map((i) => (
                  <Slot key={i} uri={photos[i]} tint={TINTS[i]} onHold={removePhoto} onEmpty={addPhoto} />
                ))}
                <PressableScale onPress={addPhoto} disabled={uploading || photos.length >= 12} accessibilityRole="button" accessibilityLabel="Add a photo" outerStyle={styles.cell} style={styles.add}>
                  <Ionicons name="image-outline" size={18} color={C.body} />
                  <T size={12.5} weight="600" color={C.body}>
                    {uploading ? 'Adding…' : 'Add'}
                  </T>
                </PressableScale>
              </View>
            </View>
            {photos.length > 4 ? (
              <View style={styles.more}>
                {photos.slice(4).map((u) => (
                  <PressableScale key={u} onLongPress={() => removePhoto(u)} accessibilityLabel="Photo, hold to remove">
                    <Image source={{ uri: mediaUrl(u) }} style={styles.small} />
                  </PressableScale>
                ))}
              </View>
            ) : null}
            {photos.length ? (
              <T size={12} color={INK3}>
                Hold a photo to remove it.
              </T>
            ) : null}
          </FadeIn>

          <FadeIn index={2} style={{ gap: 8 }}>
            <Label>About the room</Label>
            <HField label="Name guests see" value={draft.name} onChangeText={(v) => put({ name: v })} maxLength={120} placeholder="e.g. Family room" />
            <HField label="Short description" value={draft.description} onChangeText={(v) => put({ description: v })} multiline maxLength={1000} placeholder="Beds, size, the view, and anything guests should know." />
          </FadeIn>

          <FadeIn index={3} style={{ gap: 8 }}>
            <Label>Price and rooms</Label>
            <HCard>
              <StepLine title="Weeknight" note="Sun to Thu" value={cash(draft.price, cur)} width={64} down={draft.price > step ? () => put({ price: draft.price - step }) : undefined} up={() => put({ price: draft.price + step })} />
              <StepLine
                title="Weekend night"
                note={`Fri and Sat · ${draft.weekend ? `${draft.weekend}% more, for every room` : 'same price'}`}
                value={cash(weekendPrice, cur)}
                width={64}
                down={draft.weekend > 0 ? () => put({ weekend: Math.max(0, draft.weekend - 5) }) : undefined}
                up={draft.weekend < 100 ? () => put({ weekend: Math.min(100, draft.weekend + 5) }) : undefined}
              />
              <StepLine title="Rooms of this type" note="How many you can sell each night" value={String(draft.units)} width={64} down={draft.units > 1 ? () => put({ units: draft.units - 1 }) : undefined} up={() => put({ units: draft.units + 1 })} />
              <StepLine title="Sleeps" note="Guests in one room" value={String(draft.sleeps)} width={64} down={draft.sleeps > 1 ? () => put({ sleeps: draft.sleeps - 1 }) : undefined} up={draft.sleeps < 20 ? () => put({ sleeps: draft.sleeps + 1 }) : undefined} />
              <View style={styles.youGet}>
                <T size={14} color={C.body}>
                  You get per weeknight, after 10%
                </T>
                <T size={14} weight="700">
                  {cash(Math.round(draft.price * 0.9), cur)}
                </T>
              </View>
            </HCard>
          </FadeIn>

          <FadeIn index={4} style={{ gap: 10 }}>
            <Label>In the room</Label>
            <View style={styles.wrap}>
              {AMENITIES.map(([k, l]) => (
                <HChip key={k} label={l} on={draft.amenities.includes(k)} onPress={() => put({ amenities: toggle(draft.amenities, k) })} />
              ))}
            </View>
          </FadeIn>

          <FadeIn index={5} style={{ gap: 10 }}>
            <Label>Needs this room meets</Label>
            <T size={13} color={INK3} style={{ marginTop: -4, lineHeight: 19 }}>
              Travellers search by these. Only pick what is true; guests rate you on it.
            </T>
            <View style={styles.wrap}>
              {NEEDS.map(([k, l]) => (
                <HChip key={k} label={l} on={draft.needs.includes(k)} onPress={() => put({ needs: toggle(draft.needs, k) })} />
              ))}
            </View>
          </FadeIn>

          {room ? <HButton title={room.is_active ? 'Hide this room for now' : 'Show this room again'} kind={room.is_active ? 'danger' : 'plain'} onPress={hide} /> : null}
        </View>
      </Screen>

      <FootBar>
        <HButton title="Preview" kind="plain" onPress={() => setPreview(true)} />
        <HButton title={dirty ? 'Save changes' : room ? 'Saved' : 'Add this room'} kind={dirty || !room ? 'main' : 'done'} busy={saving} onPress={() => (dirty || !room ? save() : undefined)} outer={{ flex: 1 }} />
      </FootBar>

      <PlanSheet visible={preview} onClose={() => setPreview(false)} background={C.page}>
        <T size={20} weight="700">
          How travellers see it
        </T>
        <View style={styles.pv}>
          {photos[0] ? <Image source={{ uri: mediaUrl(photos[0]) }} style={styles.pvImg} /> : <View style={[styles.pvImg, { backgroundColor: TINTS[0] }]} />}
          <View style={{ padding: 16, gap: 6 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
              <T size={16.5} weight="700" style={{ flex: 1 }}>
                {draft.name.trim() || 'Your room'}
              </T>
              <T size={16} weight="700">
                {cash(draft.price, cur)}
              </T>
            </View>
            <T size={13} color={INK3}>
              Sleeps {draft.sleeps}
              {draft.amenities.length ? ` · ${AMENITIES.filter(([k]) => draft.amenities.includes(k)).slice(0, 3).map(([, l]) => l).join(' · ')}` : ''}
            </T>
            {draft.description.trim() ? (
              <T size={14} color={C.body} style={{ lineHeight: 20 }}>
                {draft.description.trim()}
              </T>
            ) : null}
          </View>
        </View>
        <HButton title="Close" kind="plain" onPress={() => setPreview(false)} />
      </PlanSheet>
    </KeyboardPage>
  );
}

function Slot({ uri, tint, big, onHold, onEmpty }: { uri?: string; tint: string; big?: boolean; onHold: (u: string) => void; onEmpty: () => void }) {
  return (
    <PressableScale onPress={uri ? undefined : onEmpty} onLongPress={uri ? () => onHold(uri) : undefined} haptic={uri ? false : 'tap'} scaleTo={0.98} accessibilityLabel={uri ? 'Photo, hold to remove' : 'Empty photo space, tap to add'} outerStyle={big ? styles.bigCell : styles.cell} style={[styles.slot, { backgroundColor: tint }]}>
      {uri ? <Image source={{ uri: mediaUrl(uri) }} style={StyleSheet.absoluteFill} /> : null}
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  round: { width: 42, height: 42, borderRadius: 21, borderWidth: 1, borderColor: C.line, backgroundColor: C.white, alignItems: 'center', justifyContent: 'center' },
  photos: { flexDirection: 'row', gap: 6, aspectRatio: 2.03 },
  bigCell: { flex: 1 },
  photoGrid: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  cell: { width: '47%', flexGrow: 1, height: '48.2%' },
  slot: { width: '100%', height: '100%', borderRadius: 12, overflow: 'hidden' },
  add: { width: '100%', height: '100%', borderRadius: 12, borderWidth: 1.5, borderStyle: 'dashed', borderColor: '#C9C5BD', backgroundColor: C.white, alignItems: 'center', justifyContent: 'center', gap: 4 },
  more: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  small: { width: 64, height: 64, borderRadius: 10 },
  youGet: { flexDirection: 'row', justifyContent: 'space-between', gap: 8, paddingVertical: 13 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  pv: { borderRadius: 14, overflow: 'hidden', backgroundColor: C.white, borderWidth: 1, borderColor: C.line },
  pvImg: { height: 150, width: '100%' },
});

import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Image, ScrollView, StyleSheet, TextInput, View } from 'react-native';

import { CityPicker } from '../../src/cityPicker';
import { api, errorMessage, mediaUrl } from '../../src/api';
import { NEED_LABEL, cash } from '../../src/business';
import { isoDate } from '../../src/format';
import { Tag, gradientFor } from '../../src/kit';
import { PlanSheet } from '../../src/plan';
import type { BusinessKind, CancelPolicy, Listing, Need, StayDetail } from '../../src/types';
import { Button, C, Card, Chip, ErrorState, FadeIn, H1, PressableScale, Screen, Skeleton, T, haptic, smooth, useToast } from '../../src/ui';
import { dialog } from '../../src/dialog';

const STAY_KINDS: BusinessKind[] = ['hotel', 'guesthouse', 'lodge', 'apartment'];
const isStay = (k: string) => STAY_KINDS.includes(k as BusinessKind);
const KINDS: { key: BusinessKind; label: string }[] = [
  { key: 'hotel', label: 'Hotel' },
  { key: 'guesthouse', label: 'Guesthouse' },
  { key: 'apartment', label: 'Apartment' },
  { key: 'spa', label: 'Massage & spa' },
  { key: 'photographer', label: 'Photographer' },
  { key: 'driver', label: 'Driver' },
  { key: 'guide', label: 'Guide & trips' },
  { key: 'chef', label: 'Chef' },
];
const NEEDS: Need[] = ['kids', 'halal', 'stepfree', 'solo', 'quiet', 'vegan', 'gluten', 'pets', 'photo'];
const CANCEL: { key: CancelPolicy; label: string }[] = [
  { key: 'free_3_days', label: 'Free 3 days' },
  { key: 'free_7_days', label: 'Free 7 days' },
  { key: 'non_refundable', label: 'No refund' },
];
const PCTS = [0, 10, 20, 30];

function statusOf(l: Listing): { label: string; bg: string; ink: string } {
  if (l.status === 'draft' && l.review_note) return { label: 'Fix needed', bg: C.amberSoft, ink: C.amberInk };
  if (l.status === 'draft') return { label: 'Draft', bg: C.bg, ink: C.muted };
  if (l.status === 'pending_review') return { label: 'In review', bg: C.amberSoft, ink: C.amberInk };
  if (l.status === 'suspended') return { label: 'Suspended', bg: '#FEF2F2', ink: '#991B1B' };
  return l.paused ? { label: 'Paused', bg: C.bg, ink: C.muted } : { label: 'Live', bg: C.greenSoft, ink: C.green };
}

/** Price of one night that starts on `d`: Friday and Saturday nights and 15 Dec – 5 Jan can cost more. */
function nightPrice(base: number, d: Date, weekend: number, season: number): number {
  const md = `${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const inSeason = md >= '12-15' || md <= '01-05';
  const wk = d.getDay() === 5 || d.getDay() === 6;
  return Math.round(base * (1 + (wk ? weekend : 0) / 100) * (1 + (inSeason ? season : 0) / 100));
}

type Draft = Pick<StayDetail, 'name' | 'about' | 'needs_supported' | 'check_in_time' | 'check_out_time' | 'cancellation'> & {
  min_nights: number;
  weekend_pct: number;
  season_pct: number;
  city: string;
};

export default function BizListings() {
  const params = useLocalSearchParams<{ add?: string }>();
  const toast = useToast();
  const [list, setList] = useState<Listing[] | null>(null);
  const [sel, setSel] = useState<string | null>(null);
  const [detail, setDetail] = useState<StayDetail | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [closed, setClosed] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [adding, setAdding] = useState(false);
  const [newRoom, setNewRoom] = useState<{ name: string; price: string } | null>(null);

  const loadList = useCallback(async () => {
    setError(null);
    try {
      const l = await api.biz.listings();
      smooth();
      setList(l);
      setSel((s) => s ?? l[0]?.id ?? null);
    } catch (e) {
      setError(errorMessage(e));
    }
  }, []);
  useFocusEffect(
    useCallback(() => {
      loadList();
    }, [loadList]),
  );
  useEffect(() => {
    if (params.add) setAdding(true);
  }, [params.add]);

  const loadDetail = useCallback(async (id: string) => {
    try {
      const [d, c] = await Promise.all([api.biz.listing(id), api.biz.closed(id)]);
      smooth();
      setDetail(d);
      setClosed(c);
      setDraft({
        name: d.name,
        about: d.about,
        needs_supported: d.needs_supported,
        check_in_time: d.check_in_time.slice(0, 5),
        check_out_time: d.check_out_time.slice(0, 5),
        cancellation: d.cancellation,
        min_nights: d.min_nights ?? 1,
        weekend_pct: d.weekend_pct ?? 0,
        season_pct: d.season_pct ?? 0,
        city: d.destination_slug ?? '',
      });
    } catch (e) {
      toast(errorMessage(e), 'error');
    }
  }, [toast]);
  useEffect(() => {
    if (sel) {
      setDetail(null);
      loadDetail(sel);
    }
  }, [sel, loadDetail]);

  const current = list?.find((l) => l.id === sel) ?? null;
  const stay = detail ? isStay(detail.kind) : true;
  const dirty =
    !!detail &&
    !!draft &&
    (draft.name !== detail.name ||
      draft.about !== detail.about ||
      draft.needs_supported.join() !== detail.needs_supported.join() ||
      draft.check_in_time !== detail.check_in_time.slice(0, 5) ||
      draft.check_out_time !== detail.check_out_time.slice(0, 5) ||
      draft.cancellation !== detail.cancellation ||
      draft.min_nights !== (detail.min_nights ?? 1) ||
      draft.weekend_pct !== (detail.weekend_pct ?? 0) ||
      draft.season_pct !== (detail.season_pct ?? 0) ||
      draft.city !== (detail.destination_slug ?? ''));
  const put = (patch: Partial<Draft>) => setDraft((d) => (d ? { ...d, ...patch } : d));

  const save = async () => {
    if (!detail || !draft) return;
    setSaving(true);
    try {
      const d = await api.biz.updateListing(detail.id, {
        ...(draft.city && draft.city !== detail.destination_slug ? { destination_slug: draft.city } : {}),
        name: draft.name.trim(),
        about: draft.about.trim(),
        needs_supported: draft.needs_supported,
        check_in_time: draft.check_in_time,
        check_out_time: draft.check_out_time,
        cancellation: draft.cancellation,
        min_nights: draft.min_nights,
        weekend_pct: draft.weekend_pct,
        season_pct: draft.season_pct,
      });
      haptic.success();
      setDetail(d);
      toast('Saved');
      loadList();
    } catch (e) {
      toast(errorMessage(e), 'error');
    } finally {
      setSaving(false);
    }
  };

  const togglePaused = async () => {
    if (!detail) return;
    try {
      const d = await api.biz.updateListing(detail.id, { paused: !detail.paused });
      haptic.firm();
      smooth();
      setDetail(d);
      toast(d.paused ? "Paused · travellers can't book it for now" : 'Live again');
      loadList();
    } catch (e) {
      toast(errorMessage(e), 'error');
    }
  };

  const submit = async () => {
    if (!detail) return;
    try {
      if (dirty) await save();
      await api.biz.submitListing(detail.id);
      haptic.success();
      toast('Sent for review. We usually check within 2 days.');
      loadList();
    } catch (e) {
      toast(errorMessage(e), 'error');
    }
  };

  const addPhoto = async () => {
    if (!detail) return;
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      toast('Allow photo access to add pictures', 'info');
      return;
    }
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.6, base64: true });
    const a = res.assets?.[0];
    if (res.canceled || !a?.base64) return;
    try {
      const type = a.mimeType === 'image/png' ? 'image/png' : a.mimeType === 'image/webp' ? 'image/webp' : 'image/jpeg';
      const p = await api.biz.uploadListingPhoto(detail.id, a.base64, type);
      haptic.firm();
      smooth();
      setDetail((d) => (d ? { ...d, photos: [...d.photos, p] } : d));
    } catch (e) {
      toast(errorMessage(e), 'error');
    }
  };

  const removePhoto = (id: number) =>
    dialog('Remove this photo?', 'Travellers will no longer see it on your listing.', [
      { text: 'Keep', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: async () => {
          if (!detail) return;
          try {
            await api.biz.deleteListingPhoto(detail.id, id);
            smooth();
            setDetail((d) => (d ? { ...d, photos: d.photos.filter((p) => p.id !== id) } : d));
          } catch (e) {
            toast(errorMessage(e), 'error');
          }
        },
      },
    ]);

  const roomChange = async (roomId: string, patch: { units?: number; price_cents?: number; is_active?: boolean }) => {
    if (!detail) return;
    setDetail((d) => (d ? { ...d, rooms: d.rooms.map((r) => (r.id === roomId ? { ...r, ...patch } : r)) } : d));
    try {
      await api.biz.updateRoom(detail.id, roomId, patch);
    } catch (e) {
      toast(errorMessage(e), 'error');
      loadDetail(detail.id);
    }
  };

  const extraChange = async (extraId: string, patch: { price_cents?: number; is_active?: boolean }) => {
    if (!detail) return;
    setDetail((d) => (d ? { ...d, extras: d.extras.map((r) => (r.id === extraId ? { ...r, ...patch } : r)) } : d));
    try {
      await api.biz.updateExtra(detail.id, extraId, patch);
    } catch (e) {
      toast(errorMessage(e), 'error');
      loadDetail(detail.id);
    }
  };

  const addItem = async () => {
    if (!detail || !newRoom) return;
    const cents = Math.round(Number(newRoom.price.replace(/,/g, '')) * 100);
    if (newRoom.name.trim().length < 2 || !(cents > 0)) {
      toast('Add a name and a price', 'info');
      return;
    }
    try {
      if (stay) {
        const r = await api.biz.addRoom(detail.id, { name: newRoom.name.trim(), sleeps: 2, units: 1, price_cents: cents });
        setDetail((d) => (d ? { ...d, rooms: [...d.rooms, r] } : d));
      } else {
        const x = await api.biz.addExtra(detail.id, { name: newRoom.name.trim(), price_cents: cents });
        setDetail((d) => (d ? { ...d, extras: [...d.extras, x] } : d));
      }
      haptic.firm();
      smooth();
      setNewRoom(null);
    } catch (e) {
      toast(errorMessage(e), 'error');
    }
  };

  // The next 14 days, with the price of the cheapest room each night.
  const days = useMemo(() => {
    const base = detail?.rooms.filter((r) => r.is_active).reduce((m, r) => Math.min(m, r.price_cents), Infinity) ?? Infinity;
    const today = new Date();
    return Array.from({ length: 14 }, (_, i) => {
      const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() + i);
      const iso = isoDate(d);
      const price = Number.isFinite(base) && draft ? nightPrice(base, d, draft.weekend_pct, draft.season_pct) : null;
      return { iso, wd: d.toLocaleDateString('en-GB', { weekday: 'short' }), n: d.getDate(), price, closed: closed.includes(iso), up: price != null && price > base };
    });
  }, [detail, draft, closed]);

  const toggleDay = async (iso: string, isClosed: boolean) => {
    if (!detail) return;
    haptic.select();
    smooth(150);
    setClosed((c) => (isClosed ? c.filter((x) => x !== iso) : [...c, iso]));
    try {
      setClosed(await api.biz.setClosed(detail.id, iso, !isClosed));
    } catch (e) {
      toast(errorMessage(e), 'error');
    }
  };

  const fromPrice = detail?.rooms.filter((r) => r.is_active).reduce((m, r) => Math.min(m, r.price_cents), Infinity);

  return (
    <View style={{ flex: 1, backgroundColor: C.page }}>
      <Screen background={C.page} bottomSpace={120}>
        <View style={styles.pad}>
          <FadeIn style={styles.head}>
            <View style={{ flex: 1 }}>
              <H1>Listings</H1>
              <T color={C.muted}>Stays and services travellers can book</T>
            </View>
            <PressableScale onPress={() => setAdding(true)} style={styles.addBtn}>
              <T weight="700" color={C.white}>
                + Add
              </T>
            </PressableScale>
          </FadeIn>

          {error && !list ? (
            <ErrorState message={error} onRetry={loadList} />
          ) : !list ? (
            <Skeleton style={{ height: 200 }} />
          ) : (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.bleed} contentContainerStyle={{ paddingHorizontal: 20, gap: 8 }}>
              {list.map((l, i) => {
                const st = statusOf(l);
                const on = l.id === sel;
                return (
                  <PressableScale key={l.id} onPress={() => setSel(l.id)} style={[styles.item, on && styles.itemOn]}>
                    {l.cover ? (
                      <Image source={{ uri: mediaUrl(l.cover) }} style={styles.thumb} />
                    ) : (
                      <LinearGradient colors={gradientFor(l.name, i)} style={styles.thumb} />
                    )}
                    <View style={{ flex: 1, gap: 3 }}>
                      <T weight="700" lines={1}>
                        {l.name}
                      </T>
                      <View style={styles.row}>
                        <Tag label={st.label} bg={st.bg} ink={st.ink} />
                        <T size={12} color={C.muted}>
                          {l.bookings_month} this month
                        </T>
                      </View>
                    </View>
                  </PressableScale>
                );
              })}
            </ScrollView>
          )}

          {sel && (!detail || !draft) ? (
            <Skeleton style={{ height: 420 }} />
          ) : detail && draft && current ? (
            <FadeIn style={{ gap: 16 }}>
              <Card style={styles.editor}>
                <View style={styles.between}>
                  <T size={18} weight="700">
                    Edit listing
                  </T>
                  {current.status === 'verified' ? (
                    <PressableScale onPress={togglePaused} style={[styles.live, detail.paused ? styles.liveOff : styles.liveOn]}>
                      <T size={13} weight="700" color={detail.paused ? C.muted : C.green}>
                        {detail.paused ? 'Paused · tap to go live' : '● Live'}
                      </T>
                    </PressableScale>
                  ) : (
                    <Tag label={statusOf(current).label} bg={statusOf(current).bg} ink={statusOf(current).ink} />
                  )}
                </View>

                <View style={{ gap: 8 }}>
                  <View style={styles.between}>
                    <T size={13} weight="700">
                      Photos
                    </T>
                    <T size={12} weight="700" color={detail.photos.length >= 3 ? C.green : C.amberInk}>
                      {detail.photos.length >= 3 ? `${detail.photos.length} photos · good` : `${detail.photos.length}/3 to look your best`}
                    </T>
                  </View>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                    {detail.photos.map((p, i) => (
                      <PressableScale key={p.id} onLongPress={() => removePhoto(p.id)} accessibilityLabel="Photo, hold to remove">
                        <Image source={{ uri: mediaUrl(p.url) }} style={styles.photo} />
                        {i === 0 ? (
                          <View style={styles.cover}>
                            <T size={11} weight="700" color={C.white}>
                              Cover
                            </T>
                          </View>
                        ) : null}
                      </PressableScale>
                    ))}
                    <PressableScale onPress={addPhoto} style={[styles.photo, styles.addPhoto]}>
                      <Ionicons name="add" size={22} color={C.muted} />
                      <T size={12} weight="700" color={C.muted}>
                        Photo
                      </T>
                    </PressableScale>
                  </ScrollView>
                  <T size={11} color={C.faint}>
                    Hold a photo to remove it.
                  </T>
                </View>

                <View style={{ gap: 6 }}>
                  <T size={13} weight="700">
                    Name
                  </T>
                  <TextInput value={draft.name} onChangeText={(v) => put({ name: v })} style={styles.field} maxLength={120} />
                </View>
                <View style={{ gap: 6 }}>
                  <T size={13} weight="700">
                    City
                  </T>
                  {!detail.destination_slug ? (
                    <T size={12} weight="700" color={C.amberInk}>
                      Pick the city your business is in, then send the listing for checking again.
                    </T>
                  ) : null}
                  <CityPicker value={draft.city} onChange={(v) => put({ city: v })} />
                </View>
                <View style={{ gap: 6 }}>
                  <T size={13} weight="700">
                    About
                  </T>
                  <TextInput
                    value={draft.about}
                    onChangeText={(v) => put({ about: v })}
                    style={[styles.field, { height: 90, paddingTop: 12, textAlignVertical: 'top' }]}
                    multiline
                    maxLength={4000}
                    placeholder="What makes your place special? At least 20 characters."
                    placeholderTextColor={C.slate}
                  />
                </View>

                <View style={styles.box}>
                  <T size={14} weight="700">
                    {stay ? 'Rooms' : 'What travellers can book'}
                  </T>
                  {(stay ? detail.rooms : detail.extras).map((r) => {
                    const room = 'units' in r ? r : null;
                    const step = r.price_cents >= 100000 ? 1000 : 500;
                    return (
                      <View key={r.id} style={[styles.roomRow, !r.is_active && { opacity: 0.5 }]}>
                        <View style={{ flex: 1, gap: 2 }}>
                          <T weight="700">{r.name}</T>
                          <T size={12} color={C.muted}>
                            {room ? `Sleeps ${room.sleeps} · ` : ''}
                            {cash(r.price_cents, detail.currency)}
                            {stay ? ' a night' : ''}
                          </T>
                        </View>
                        <Stepper
                          label="Price"
                          value={cash(r.price_cents, detail.currency)}
                          down={() => (room ? roomChange(r.id, { price_cents: Math.max(step, r.price_cents - step) }) : extraChange(r.id, { price_cents: Math.max(0, r.price_cents - step) }))}
                          up={() => (room ? roomChange(r.id, { price_cents: r.price_cents + step }) : extraChange(r.id, { price_cents: r.price_cents + step }))}
                        />
                        {room ? (
                          <Stepper
                            label="Rooms"
                            value={String(room.units)}
                            down={() => roomChange(r.id, { units: Math.max(1, room.units - 1) })}
                            up={() => roomChange(r.id, { units: room.units + 1 })}
                          />
                        ) : null}
                      </View>
                    );
                  })}
                  {newRoom ? (
                    <FadeIn style={{ gap: 8 }}>
                      <TextInput
                        value={newRoom.name}
                        onChangeText={(v) => setNewRoom({ ...newRoom, name: v })}
                        placeholder={stay ? 'Room name, e.g. Sea-view double' : 'e.g. 60-min massage'}
                        placeholderTextColor={C.slate}
                        style={styles.field}
                      />
                      <View style={styles.row}>
                        <TextInput
                          value={newRoom.price}
                          onChangeText={(v) => setNewRoom({ ...newRoom, price: v.replace(/[^\d.]/g, '') })}
                          placeholder={`Price in ${detail.currency}`}
                          placeholderTextColor={C.slate}
                          keyboardType="decimal-pad"
                          style={[styles.field, { flex: 1 }]}
                        />
                        <PressableScale onPress={addItem} style={styles.smallBtn}>
                          <T weight="700" color={C.white}>
                            Add
                          </T>
                        </PressableScale>
                      </View>
                    </FadeIn>
                  ) : (
                    <PressableScale onPress={() => { smooth(); setNewRoom({ name: '', price: '' }); }} style={styles.dashed}>
                      <T size={13} weight="700">
                        + {stay ? 'Add a room type' : 'Add something to book'}
                      </T>
                    </PressableScale>
                  )}
                </View>

                {stay ? (
                  <View style={styles.box}>
                    <View style={styles.between}>
                      <View>
                        <T size={13} weight="700">
                          Shortest stay
                        </T>
                        <T size={12} color={C.muted}>
                          {draft.min_nights > 1 ? `Guests book at least ${draft.min_nights} nights` : 'One night is fine'}
                        </T>
                      </View>
                      <Stepper value={String(draft.min_nights)} down={() => put({ min_nights: Math.max(1, draft.min_nights - 1) })} up={() => put({ min_nights: Math.min(30, draft.min_nights + 1) })} />
                    </View>
                    <ChipRow label="Check-in from" opts={['12:00', '14:00', '15:00']} value={draft.check_in_time} onPick={(v) => put({ check_in_time: v })} />
                    <ChipRow label="Check-out by" opts={['10:00', '11:00', '12:00']} value={draft.check_out_time} onPick={(v) => put({ check_out_time: v })} />
                  </View>
                ) : null}

                <View style={[styles.box, { backgroundColor: '#FFFBEB', borderColor: '#FDE68A' }]}>
                  <View>
                    <T size={14} weight="700">
                      Prices that change by date
                    </T>
                    <T size={12} color="#78350F">
                      Busy days can cost more. Travellers always see the final price before paying.
                    </T>
                  </View>
                  <ChipRow label="Fri & Sat nights" opts={PCTS.map(String)} value={String(draft.weekend_pct)} format={(v) => (v === '0' ? 'Same' : `+${v}%`)} onPick={(v) => put({ weekend_pct: Number(v) })} />
                  <ChipRow label="Holiday season · 15 Dec – 5 Jan" opts={PCTS.map(String)} value={String(draft.season_pct)} format={(v) => (v === '0' ? 'Same' : `+${v}%`)} onPick={(v) => put({ season_pct: Number(v) })} />
                </View>

                <View style={{ gap: 8 }}>
                  <View>
                    <T size={13} weight="700">
                      Needs this listing meets
                    </T>
                    <T size={12} color={C.muted}>
                      These decide who sees you as a good fit. Only pick what's true; Romoa may check.
                    </T>
                  </View>
                  <View style={styles.wrap}>
                    {NEEDS.map((n) => {
                      const on = draft.needs_supported.includes(n);
                      return (
                        <Chip
                          key={n}
                          small
                          label={`${on ? '✓ ' : ''}${NEED_LABEL[n]}`}
                          on={on}
                          tone="blue"
                          onPress={() => put({ needs_supported: on ? draft.needs_supported.filter((x) => x !== n) : [...draft.needs_supported, n] })}
                        />
                      );
                    })}
                  </View>
                </View>

                <View style={{ gap: 8 }}>
                  <View style={styles.between}>
                    <T size={13} weight="700">
                      Open days · next 2 weeks
                    </T>
                    <T size={12} color={C.muted}>
                      Tap to close or open
                    </T>
                  </View>
                  <View style={styles.days}>
                    {days.map((d) => (
                      <PressableScale
                        key={d.iso}
                        onPress={() => toggleDay(d.iso, d.closed)}
                        style={[styles.day, d.closed ? styles.dayClosed : styles.dayOpen]}
                        accessibilityLabel={`${d.wd} ${d.n}, ${d.closed ? 'closed' : 'open'}`}
                      >
                        <T size={10} weight="700" color={d.closed ? C.slate : C.muted}>
                          {d.wd}
                        </T>
                        <T size={15} weight="700" color={d.closed ? C.slate : C.primary}>
                          {d.n}
                        </T>
                        <T size={9} weight="700" color={d.closed ? C.slate : d.up ? '#B45309' : C.muted}>
                          {d.closed ? 'shut' : d.price != null ? cash(d.price, detail.currency) : ''}
                        </T>
                      </PressableScale>
                    ))}
                  </View>
                </View>

                <View style={{ gap: 8 }}>
                  <T size={13} weight="700">
                    Cancellation
                  </T>
                  <View style={styles.row}>
                    {CANCEL.map((c) => (
                      <PressableScale key={c.key} onPress={() => put({ cancellation: c.key })} style={[styles.opt, draft.cancellation === c.key && styles.optOn]}>
                        <T size={12} weight="700" color={draft.cancellation === c.key ? C.primary : C.ink}>
                          {c.label}
                        </T>
                      </PressableScale>
                    ))}
                  </View>
                </View>
              </Card>

              <View style={{ gap: 8 }}>
                <T size={19} weight="700">
                  How travellers see it
                </T>
                <Card style={styles.preview}>
                  {detail.photos[0] ? (
                    <Image source={{ uri: mediaUrl(detail.photos[0].url) }} style={styles.previewImg} />
                  ) : (
                    <LinearGradient colors={gradientFor(detail.name)} style={styles.previewImg} />
                  )}
                  <View style={{ flex: 1, gap: 3 }}>
                    <T weight="700" lines={1}>
                      {draft.name}
                    </T>
                    <T size={12} color={C.muted}>
                      {detail.rating ? `★ ${detail.rating.toFixed(1)} (${detail.review_count}) · ` : ''}
                      {detail.status === 'verified' ? '✓ Verified' : 'Not live yet'}
                    </T>
                    <T size={12} weight="600" color="#1E3A8A" lines={1}>
                      {draft.needs_supported.slice(0, 3).map((n) => `✓ ${NEED_LABEL[n]}`).join(' · ') || 'Add needs to show them here'}
                    </T>
                    {fromPrice && Number.isFinite(fromPrice) ? (
                      <T size={13} color={C.muted}>
                        from <T weight="700">{cash(fromPrice, detail.currency)}</T>
                        {stay ? ' a night' : ''} · {CANCEL.find((c) => c.key === draft.cancellation)?.label.replace('Free', 'Free cancel')}
                      </T>
                    ) : null}
                  </View>
                </Card>
              </View>

              {current.status === 'draft' && current.review_note ? (
                <View style={{ padding: 14, borderRadius: 16, backgroundColor: '#FFFBEB', borderWidth: 1, borderColor: '#FDE68A', gap: 4 }}>
                  <T size={13} weight="700" color="#78350F">
                    Romoa asked you to fix one thing
                  </T>
                  <T size={14} color="#78350F">
                    “{current.review_note}”. Fix it, then send it for review again.
                  </T>
                </View>
              ) : null}
              {current.status === 'draft' ? (
                <Button title={current.review_note ? 'Send for review again' : 'Send for review'} icon="paper-plane-outline" onPress={submit} />
              ) : null}
              <Button title={dirty ? 'Save changes' : '✓ Saved'} kind={dirty ? 'primary' : 'ghost'} loading={saving} disabled={!dirty} onPress={save} />
            </FadeIn>
          ) : list && list.length === 0 ? (
            <Card style={{ padding: 20, gap: 8, alignItems: 'center' }}>
              <T size={17} weight="700">
                No listings yet
              </T>
              <T color={C.muted} style={{ textAlign: 'center' }}>
                Add your first stay or service. You can save it as a draft and send it for review when it's ready.
              </T>
              <Button title="+ Add a listing" onPress={() => setAdding(true)} />
            </Card>
          ) : null}
        </View>
      </Screen>

      <AddSheet
        visible={adding}
        onClose={() => setAdding(false)}
        onCreated={(l) => {
          setAdding(false);
          setList((x) => [l, ...(x ?? [])]);
          setSel(l.id);
        }}
      />
    </View>
  );
}

function Stepper({ label, value, down, up }: { label?: string; value: string; down: () => void; up: () => void }) {
  return (
    <View style={{ alignItems: 'center', gap: 2 }}>
      {label ? (
        <T size={10} weight="700" color={C.faint}>
          {label.toUpperCase()}
        </T>
      ) : null}
      <View style={styles.stepper}>
        <PressableScale onPress={() => { haptic.select(); down(); }} style={styles.stepBtn} accessibilityLabel={`Less ${label ?? ''}`}>
          <T size={16} weight="700">
            −
          </T>
        </PressableScale>
        <T size={13} weight="700" style={{ minWidth: 34, textAlign: 'center' }}>
          {value}
        </T>
        <PressableScale onPress={() => { haptic.select(); up(); }} style={styles.stepBtn} accessibilityLabel={`More ${label ?? ''}`}>
          <T size={16} weight="700">
            +
          </T>
        </PressableScale>
      </View>
    </View>
  );
}

function ChipRow({ label, opts, value, onPick, format }: { label: string; opts: string[]; value: string; onPick: (v: string) => void; format?: (v: string) => string }) {
  return (
    <View style={{ gap: 6 }}>
      <T size={13} weight="700">
        {label}
      </T>
      <View style={styles.row}>
        {opts.map((o) => (
          <PressableScale key={o} onPress={() => { haptic.select(); onPick(o); }} style={[styles.opt, value === o && styles.optOn]}>
            <T size={13} weight="700" color={value === o ? C.primary : C.ink}>
              {format ? format(o) : o}
            </T>
          </PressableScale>
        ))}
      </View>
    </View>
  );
}

function AddSheet({ visible, onClose, onCreated }: { visible: boolean; onClose: () => void; onCreated: (l: Listing) => void }) {
  const toast = useToast();
  const [kind, setKind] = useState<BusinessKind>('hotel');
  const [name, setName] = useState('');
  const [city, setCity] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (visible) setName('');
  }, [visible]);
  return (
    <PlanSheet visible={visible} onClose={onClose}>
      <T size={20} weight="700">
        Add a listing
      </T>
      <View style={styles.wrap}>
        {KINDS.map((k) => (
          <Chip key={k.key} small label={k.label} on={kind === k.key} tone="blue" onPress={() => setKind(k.key)} />
        ))}
      </View>
      <TextInput value={name} onChangeText={setName} placeholder="Name travellers will see" placeholderTextColor={C.slate} style={styles.field} maxLength={120} />
      <CityPicker value={city} onChange={setCity} />
      <Button
        title="Create draft"
        loading={busy}
        disabled={name.trim().length < 2 || !city}
        onPress={async () => {
          setBusy(true);
          try {
            const l = await api.biz.createListing(kind, name.trim(), city);
            haptic.success();
            onCreated(l);
          } catch (e) {
            toast(errorMessage(e), 'error');
          } finally {
            setBusy(false);
          }
        }}
      />
    </PlanSheet>
  );
}

const styles = StyleSheet.create({
  pad: { paddingHorizontal: 20, gap: 18 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  addBtn: { height: 44, paddingHorizontal: 16, borderRadius: 22, backgroundColor: C.primary, justifyContent: 'center' },
  bleed: { marginHorizontal: -20 },
  item: { width: 250, flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, borderRadius: 18, borderWidth: 2, borderColor: C.line, backgroundColor: C.white },
  itemOn: { borderColor: C.primary },
  thumb: { width: 52, height: 52, borderRadius: 14 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  between: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  editor: { padding: 16, gap: 18 },
  live: { height: 34, paddingHorizontal: 12, borderRadius: 17, borderWidth: 1.5, justifyContent: 'center' },
  liveOn: { backgroundColor: C.greenSoft, borderColor: '#BBF7D0' },
  liveOff: { backgroundColor: C.white, borderColor: C.edge },
  photo: { width: 92, height: 92, borderRadius: 14 },
  cover: { position: 'absolute', left: 6, bottom: 6, paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6, backgroundColor: 'rgba(15,23,42,0.7)' },
  addPhoto: { borderWidth: 1.5, borderStyle: 'dashed', borderColor: C.slate, alignItems: 'center', justifyContent: 'center' },
  field: { height: 48, borderRadius: 14, borderWidth: 1.5, borderColor: C.edge, backgroundColor: C.white, paddingHorizontal: 14, fontSize: 15, color: C.ink },
  box: { padding: 14, borderRadius: 18, backgroundColor: '#F8FBFF', borderWidth: 1, borderColor: '#DBEAFE', gap: 12 },
  roomRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 6, borderTopWidth: 1, borderTopColor: C.line },
  dashed: { height: 42, borderRadius: 12, borderWidth: 1.5, borderStyle: 'dashed', borderColor: C.edge, alignItems: 'center', justifyContent: 'center' },
  smallBtn: { height: 48, paddingHorizontal: 18, borderRadius: 14, backgroundColor: C.primary, justifyContent: 'center' },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  stepBtn: { width: 30, height: 30, borderRadius: 15, borderWidth: 1.5, borderColor: C.edge, backgroundColor: C.white, alignItems: 'center', justifyContent: 'center' },
  opt: { flex: 1, height: 38, borderRadius: 12, borderWidth: 1.5, borderColor: C.edge, backgroundColor: C.white, alignItems: 'center', justifyContent: 'center' },
  optOn: { borderColor: C.primary, backgroundColor: C.soft },
  days: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  day: { width: '12.6%', flexGrow: 1, height: 62, borderRadius: 12, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center', gap: 1 },
  dayOpen: { backgroundColor: C.soft, borderColor: '#93C5FD' },
  dayClosed: { backgroundColor: C.bg, borderColor: C.line },
  preview: { flexDirection: 'row', gap: 12, padding: 10 },
  previewImg: { width: 84, height: 84, borderRadius: 16 },
});

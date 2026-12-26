import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from '../../src/Gradient';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Image, ScrollView, Share, StyleSheet, View, useWindowDimensions } from 'react-native';
import MapView, { Marker } from 'react-native-maps';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ApiError, api, errorMessage } from '../../src/api';
import { useAuth } from '../../src/auth';
import { KIND, POLICY, addDays, dayName, hhmm, isoDate, money, monthName, needInfo, parseDate } from '../../src/format';
import { Stars, TRAVELLER, ago, dateRange, gradientFor } from '../../src/kit';
import { useApprox } from '../../src/currency';
import { messagePlace } from '../../src/messages';
import { PlaceInfo } from '../../src/placeinfo';
import { useTrips } from '../../src/trips';
import type { Need, RoomAvailability, StayUpdate, TravellerType } from '../../src/types';
import {
  C,
  Chip,
  ErrorState,
  FadeIn,
  type IconName,
  Loading,
  PressableScale,
  RoundButton,
  Skeleton,
  Stepper,
  T,
  haptic,
  smooth,
  useCountTo,
  useToast,
} from '../../src/ui';
import { useAsync } from '../../src/useAsync';

const HERO = 330;
const DAYS_AHEAD = 90;

const AMENITY: Partial<Record<Need, { label: string; icon: IconName }>> = {
  kids: { label: 'Kids & cots', icon: 'happy-outline' },
  halal: { label: 'Halal food', icon: 'restaurant-outline' },
  stepfree: { label: 'Step-free', icon: 'accessibility-outline' },
  solo: { label: '24h desk', icon: 'time-outline' },
  quiet: { label: 'Quiet rooms', icon: 'moon-outline' },
  vegan: { label: 'Vegan menu', icon: 'leaf-outline' },
  gluten: { label: 'Gluten-free', icon: 'nutrition-outline' },
  pets: { label: 'Pets welcome', icon: 'paw-outline' },
  photo: { label: 'Photo spot', icon: 'camera-outline' },
};

const SLIDE_LABELS = ['The place', 'Rooms', 'Around', 'Food', 'Views'];
const FILTERS: { key: TravellerType; label: string }[] = [
  { key: '', label: 'All' },
  { key: 'family', label: 'Families' },
  { key: 'halal', label: 'Halal' },
  { key: 'solo', label: 'Solo women' },
  { key: 'access', label: 'Step-free' },
];

export default function StayScreen() {
  const { id, book } = useLocalSearchParams<{ id: string; book?: string }>();
  const { user, needs } = useAuth();
  const { current, trips, refresh } = useTrips();
  const toast = useToast();
  const approx = useApprox();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const scrollY = useRef(new Animated.Value(0)).current;
  const scroller = useRef<ScrollView>(null);
  const roomsY = useRef(0);

  const stay = useAsync(() => api.stay(id, needs), [id, needs.join(',')]);
  const reviews = useAsync(() => api.reviews(id, 'stay'), [id]);

  // Dates: your trip to this place if you have one, otherwise tomorrow for 2 nights.
  const tripHere = useMemo(() => {
    const slug = stay.data?.destination_slug;
    if (!slug) return null;
    if (current?.destination.slug === slug) return current;
    return trips.find((t) => t.destination.slug === slug) ?? null;
  }, [stay.data?.destination_slug, current, trips]);

  const today = useMemo(() => addDays(new Date(), 0), []);
  const [checkIn, setCheckIn] = useState(() => addDays(today, 1));
  const [nights, setNights] = useState(2);
  const [guests, setGuests] = useState(2);
  const [changing, setChanging] = useState(false);
  const usedTrip = useRef<string | null>(null);
  useEffect(() => {
    if (!tripHere || usedTrip.current === tripHere.id) return;
    usedTrip.current = tripHere.id;
    if (tripHere.start_date && tripHere.end_date && parseDate(tripHere.start_date) >= today) {
      setCheckIn(parseDate(tripHere.start_date));
      setNights(Math.max(1, tripHere.day_count - 1));
    }
    setGuests(Math.max(1, tripHere.adults + tripHere.kids));
  }, [tripHere, today]);

  const ci = isoDate(checkIn);
  const co = isoDate(addDays(checkIn, nights));
  const avail = useAsync<RoomAvailability[]>(() => api.availability(id, ci, co), [id, ci, co]);

  const [roomId, setRoomId] = useState<string | null>(null);
  const [extras, setExtras] = useState<string[]>([]);
  const [saved, setSaved] = useState<boolean | null>(null);
  const [slide, setSlide] = useState(0);
  const [filter, setFilter] = useState<TravellerType>('');
  const [booking, setBooking] = useState(false);

  const rooms = stay.data?.rooms ?? [];
  const freeById = useMemo(() => new Map((avail.data ?? []).map((r) => [r.room_id, r.free])), [avail.data]);
  const availById = useMemo(() => new Map((avail.data ?? []).map((r) => [r.room_id, r])), [avail.data]);
  const room = rooms.find((r) => r.id === roomId) ?? null;

  // Pick the first room that fits the group and is free, and drop a choice that no longer works.
  useEffect(() => {
    if (!rooms.length || !avail.data) return;
    const ok = (r: (typeof rooms)[number]) => r.sleeps >= guests && (freeById.get(r.id) ?? 0) > 0;
    if (!room || !ok(room)) setRoomId(rooms.find(ok)?.id ?? null);
  }, [rooms, avail.data, guests, freeById, room]);

  // Came from "Book this stay": glide to the rooms.
  const jumped = useRef(false);
  useEffect(() => {
    if (book !== '1' || jumped.current || !stay.data || roomsY.current === 0) return;
    jumped.current = true;
    setTimeout(() => scroller.current?.scrollTo({ y: HERO + roomsY.current - 90, animated: true }), 350);
  });

  const maxGuests = Math.max(1, ...rooms.map((r) => r.sleeps));
  const extrasCents = (stay.data?.extras ?? []).filter((e) => extras.includes(e.id)).reduce((s, e) => s + e.price_cents, 0);
  // The server's price for these exact nights (weekends, season and any deal), else the simple nightly price.
  const picked = room ? availById.get(room.id) : undefined;
  const total = room ? (picked ? picked.stay_cents : room.price_cents * nights) + extrasCents : 0;
  const shownTotal = useCountTo(total);

  if (stay.loading) return <Loading />;
  if (stay.error || !stay.data) {
    return (
      <View style={{ flex: 1, paddingTop: insets.top, backgroundColor: C.page }}>
        <View style={{ padding: 20 }}>
          <RoundButton icon="chevron-back" label="Back" onPress={() => router.back()} />
        </View>
        <ErrorState message={stay.error?.message ?? 'Stay not found.'} onRetry={() => stay.reload()} />
      </View>
    );
  }
  const s = stay.data;
  const isSaved = saved ?? s.saved;
  const slides = s.photos.length ? s.photos.map((p, i) => ({ key: String(p.id), uri: p.url, label: `Photo ${i + 1}` })) : SLIDE_LABELS.map((l, i) => ({ key: l, uri: null as string | null, label: l, i }));
  const shownReviews = (reviews.data?.items ?? []).filter((r) => !filter || r.traveller_type === filter);
  const met = s.fit_items.filter((f) => f.met);

  const toggleSave = async () => {
    const on = !isSaved;
    haptic.firm();
    setSaved(on);
    try {
      await api.saveBusiness(s.id, 'stay', on);
      toast(on ? 'Saved' : 'Removed from saved', on ? 'ok' : 'info');
    } catch (e) {
      setSaved(!on);
      toast(errorMessage(e), 'error');
    }
  };

  const doBook = async () => {
    if (!user) {
      router.push('/log-in');
      return;
    }
    if (!room) return;
    setBooking(true);
    try {
      const b = await api.createBooking({ room_id: room.id, check_in: ci, check_out: co, guests, extras });
      haptic.success();
      refresh();
      router.push(`/booking/${b.id}`);
    } catch (e) {
      if (e instanceof ApiError && e.code === 'room_unavailable') avail.reload();
      toast(errorMessage(e), 'error');
    } finally {
      setBooking(false);
    }
  };

  const heroStyle = {
    transform: [
      { translateY: scrollY.interpolate({ inputRange: [-200, 0, HERO], outputRange: [-100, 0, HERO * 0.4], extrapolate: 'clamp' }) },
      { scale: scrollY.interpolate({ inputRange: [-200, 0], outputRange: [1.5, 1], extrapolate: 'clamp' }) },
    ],
  };

  return (
    <View style={{ flex: 1, backgroundColor: C.page }}>
      <Animated.ScrollView
        ref={scroller}
        showsVerticalScrollIndicator={false}
        scrollEventThrottle={16}
        onScroll={Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], { useNativeDriver: true })}
        contentContainerStyle={{ paddingBottom: insets.bottom + 130 }}
      >
        <Animated.View style={[{ height: HERO }, heroStyle]}>
          <ScrollView
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            onMomentumScrollEnd={(e) => {
              const i = Math.round(e.nativeEvent.contentOffset.x / width);
              if (i !== slide) {
                haptic.select();
                setSlide(i);
              }
            }}
          >
            {slides.map((sl, i) => (
              <View key={sl.key} style={{ width, height: HERO }}>
                {sl.uri ? (
                  <Image source={{ uri: sl.uri }} style={StyleSheet.absoluteFill} resizeMode="cover" accessibilityIgnoresInvertColors />
                ) : (
                  <>
                    <LinearGradient colors={gradientFor(`${s.name}${i}`, i)} start={{ x: 0.2, y: 0 }} end={{ x: 0.8, y: 1 }} style={StyleSheet.absoluteFill} />
                    <View style={styles.sun} />
                    <View style={[styles.wave, { bottom: 40 }]} />
                    <View style={[styles.wave, { bottom: 10, opacity: 0.4 }]} />
                  </>
                )}
              </View>
            ))}
          </ScrollView>
          <LinearGradient colors={['rgba(15,23,42,0.35)', 'transparent']} pointerEvents="none" style={[StyleSheet.absoluteFill, { bottom: '65%' }]} />
          <View style={styles.slideTag} pointerEvents="none">
            <T size={12} weight="700" color={C.white}>
              {slide + 1} / {slides.length} · {slides[slide]?.label}
            </T>
          </View>
          <View style={styles.dots} pointerEvents="none">
            {slides.map((sl, i) => (
              <View key={sl.key} style={[styles.dotBar, i === slide ? styles.dotOn : null]} />
            ))}
          </View>
        </Animated.View>

        <View style={styles.sheet}>
          <FadeIn style={{ gap: 6 }}>
            <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
              {s.fit != null ? (
                <View style={[styles.amber, { backgroundColor: '#EEF4FF' }]}>
                  <T size={12} weight="800" color={C.primary}>
                    {s.fit}% fit for you
                  </T>
                </View>
              ) : null}
              {s.status === 'verified' ? (
                <View style={[styles.amber, { backgroundColor: '#DCFCE7' }]}>
                  <T size={12} weight="700" color={C.green}>
                    {s.needs_verified ? 'Verified in person' : 'Verified business'}
                  </T>
                </View>
              ) : null}
            </View>
            <T size={26} weight="800" style={{ lineHeight: 32, letterSpacing: -0.7 }}>
              {s.name}
            </T>
            <T size={14} color={C.muted}>
              {[KIND[s.kind] ?? s.kind, s.address, s.rating != null ? `${s.rating} · ${s.review_count} reviews` : 'No reviews yet'].join(' · ')}
            </T>
            {s.deals?.length ? (
              <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap', marginTop: 2 }}>
                {s.deals.map((d) => (
                  <View key={d.kind} style={[styles.amber, { backgroundColor: C.greenSoft }]}>
                    <T size={12} weight="700" color="#14532D">
                      {d.label}
                    </T>
                  </View>
                ))}
              </View>
            ) : null}
          </FadeIn>

          {s.updates?.length ? <FromTheHotel name={s.name} updates={s.updates} /> : null}

          <FadeIn index={1} style={styles.card}>
            <View style={styles.between}>
              <T size={15} weight="800">
                Why it fits you
              </T>
              <PressableScale onPress={() => router.push('/needs')} accessibilityRole="link">
                <T size={13} weight="700" color={C.primary}>
                  Edit needs
                </T>
              </PressableScale>
            </View>
            {s.fit_items.length ? (
              <View style={styles.fitGrid}>
                {s.fit_items.map((f) => (
                  <View key={f.need} style={styles.fitCell}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                      <Ionicons name={f.met ? 'checkmark-circle' : 'close-circle'} size={15} color={f.met ? C.green : '#B45309'} />
                      <T size={13} weight="700">
                        {needInfo(f.need).label.replace('Travelling with kids', 'Kids')}
                      </T>
                    </View>
                    <T size={12} color={C.muted} style={{ lineHeight: 16 }}>
                      {f.met ? needInfo(f.need).met : needInfo(f.need).unmet}
                    </T>
                  </View>
                ))}
              </View>
            ) : (
              <T size={13} color={C.muted}>
                Pick what matters to you and we’ll show how well this stay fits.
              </T>
            )}
            {met.length && met.length === s.fit_items.length ? (
              <T size={12} color={C.green}>
                Meets everything you picked.
              </T>
            ) : null}
          </FadeIn>

          {s.about ? (
            <FadeIn index={2}>
              <T color="#334155" style={{ lineHeight: 22 }}>
                {s.about}
              </T>
            </FadeIn>
          ) : null}

          <FadeIn index={2}>
            <PlaceInfo s={s} />
          </FadeIn>

          <View
            onLayout={(e) => {
              roomsY.current = e.nativeEvent.layout.y;
            }}
            style={{ gap: 10 }}
          >
            <View style={styles.between}>
              <View style={{ flex: 1 }}>
                <T size={20} weight="800" style={{ letterSpacing: -0.4 }}>
                  Choose your room
                </T>
                <T size={13} color={C.muted}>
                  {dateRange(ci, co)} · {nights} {nights === 1 ? 'night' : 'nights'} · {guests} {guests === 1 ? 'guest' : 'guests'}
                  {tripHere ? ' · from your trip' : ''}
                </T>
              </View>
              <PressableScale
                haptic="select"
                onPress={() => {
                  smooth();
                  setChanging(!changing);
                }}
                style={styles.change}
              >
                <T size={13} weight="700" color={C.primary}>
                  {changing ? 'Done' : 'Change'}
                </T>
              </PressableScale>
            </View>
            {changing ? (
              <View style={{ gap: 10 }}>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.bleed} contentContainerStyle={styles.days}>
                  {Array.from({ length: DAYS_AHEAD }, (_, i) => addDays(today, i)).map((d) => {
                    const on = isoDate(d) === ci;
                    return (
                      <PressableScale
                        key={isoDate(d)}
                        haptic="select"
                        onPress={() => setCheckIn(d)}
                        accessibilityLabel={`Check in ${dayName(d)} ${d.getDate()} ${monthName(d)}`}
                        accessibilityState={{ selected: on }}
                        style={[styles.day, on ? styles.dayOn : null]}
                      >
                        <T size={12} color={on ? C.white : C.muted}>
                          {dayName(d)}
                        </T>
                        <T size={18} weight="700" color={on ? C.white : C.ink}>
                          {d.getDate()}
                        </T>
                        <T size={12} color={on ? C.white : C.muted}>
                          {monthName(d)}
                        </T>
                      </PressableScale>
                    );
                  })}
                </ScrollView>
                <View style={styles.between}>
                  <T weight="600">Nights</T>
                  <Stepper label="nights" value={nights} min={1} max={30} onChange={setNights} />
                </View>
                <View style={styles.between}>
                  <T weight="600">Guests</T>
                  <Stepper label="guests" value={guests} min={1} max={maxGuests} onChange={setGuests} />
                </View>
              </View>
            ) : null}
            {avail.error ? <ErrorState message={avail.error.message} onRetry={() => avail.reload()} /> : null}
            {avail.loading && !avail.data ? <Skeleton style={{ height: 70, borderRadius: 18 }} /> : null}
            {rooms.map((r) => {
              const free = freeById.get(r.id);
              const fits = r.sleeps >= guests;
              const disabled = !fits || free === 0;
              const on = r.id === roomId;
              const a = availById.get(r.id);
              const note = !fits
                ? 'Too small for your group'
                : free === 0
                  ? a?.fully_booked
                    ? 'The place is fully booked on these dates'
                    : 'Fully booked for these dates'
                  : free != null && free <= 2
                    ? `Only ${free} left for your dates`
                    : r.description || `Sleeps ${r.sleeps}`;
              return (
                <PressableScale
                  key={r.id}
                  disabled={disabled}
                  haptic="select"
                  onPress={() => {
                    smooth(180);
                    setRoomId(r.id);
                  }}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: on, disabled }}
                  style={[styles.option, on ? styles.optionOn : null]}
                >
                  <View style={[styles.radio, on ? { borderColor: C.primary } : null]}>{on ? <View style={styles.radioDot} /> : null}</View>
                  <View style={{ flex: 1, gap: 2 }}>
                    <T size={15} weight="700">
                      {r.name}
                    </T>
                    <T size={12} color={C.muted}>
                      Sleeps {r.sleeps}
                    </T>
                    <T size={12} weight="700" color={disabled || (free != null && free <= 2) ? '#B45309' : C.green}>
                      {note}
                    </T>
                    {a?.deal_label && !disabled ? (
                      <T size={12} weight="700" color="#14532D">
                        {a.deal_label}: {money(a.stay_cents, s.currency)} for {a.nights} nights{' '}
                        <T size={12} color={C.faint} style={{ textDecorationLine: 'line-through' }}>
                          {money(a.full_cents, s.currency)}
                        </T>
                      </T>
                    ) : null}
                  </View>
                  <View style={{ alignItems: 'flex-end' }}>
                    <T size={16} weight="700">
                      {money(r.price_cents, s.currency)}
                    </T>
                    <T size={11} color={C.faint}>
                      / night
                    </T>
                    {approx(r.price_cents, s.currency) ? (
                      <T size={11} color={C.muted}>
                        {approx(r.price_cents, s.currency)}
                      </T>
                    ) : null}
                  </View>
                </PressableScale>
              );
            })}
          </View>

          {s.extras.length ? (
            <FadeIn index={3} style={{ gap: 10 }}>
              <View>
                <T size={20} weight="800" style={{ letterSpacing: -0.4 }}>
                  Services from this stay
                </T>
                <T size={13} color={C.muted}>
                  Added to your booking
                </T>
              </View>
              {s.extras.map((e) => {
                const on = extras.includes(e.id);
                return (
                  <View key={e.id} style={[styles.extra, on ? { borderColor: '#93C5FD' } : null]}>
                    <View style={[styles.extraIcon, { backgroundColor: /pickup|airport|transfer/i.test(e.name) ? C.primary : /spa|massage/i.test(e.name) ? '#DB2777' : '#F59E0B' }]}>
                      <Ionicons name={/pickup|airport|transfer/i.test(e.name) ? 'car' : /spa|massage/i.test(e.name) ? 'flower' : 'sparkles'} size={18} color={C.white} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <T size={14} weight="700">
                        {e.name}
                      </T>
                      <T size={12} weight="700" color={C.muted}>
                        {money(e.price_cents, s.currency)}
                      </T>
                    </View>
                    <PressableScale
                      haptic="firm"
                      onPress={() => setExtras(on ? extras.filter((x) => x !== e.id) : [...extras, e.id])}
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: on }}
                      style={[styles.addBtn, on ? { backgroundColor: '#DCFCE7' } : null]}
                    >
                      <T size={13} weight="700" color={on ? C.green : C.primary}>
                        {on ? 'Added' : '+ Add'}
                      </T>
                    </PressableScale>
                  </View>
                );
              })}
            </FadeIn>
          ) : null}

          {s.needs_supported.length ? (
            <FadeIn index={4} style={{ gap: 10 }}>
              <T size={20} weight="800" style={{ letterSpacing: -0.4 }}>
                What’s here
              </T>
              <View style={styles.amenities}>
                {s.needs_supported.map((n) => {
                  const a = AMENITY[n];
                  if (!a) return null;
                  return (
                    <View key={n} style={styles.amenity}>
                      <Ionicons name={a.icon} size={22} color={C.primary} />
                      <T size={12} weight="700" style={{ textAlign: 'center' }}>
                        {a.label}
                      </T>
                    </View>
                  );
                })}
              </View>
            </FadeIn>
          ) : null}

          <FadeIn index={5} style={{ gap: 10 }}>
            <View style={styles.between}>
              <T size={20} weight="800" style={{ letterSpacing: -0.4 }}>
                Reviews{reviews.data?.rating != null ? ` · ${reviews.data.rating} / 5` : ''}
              </T>
              <T size={13} color={C.muted}>
                {reviews.data?.count ?? 0} reviews
              </T>
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.bleed} contentContainerStyle={{ paddingHorizontal: 20, gap: 8 }}>
              {FILTERS.map((f) => (
                <Chip
                  key={f.key || 'all'}
                  small
                  label={f.label}
                  on={filter === f.key}
                  onPress={() => {
                    smooth();
                    setFilter(f.key);
                  }}
                />
              ))}
            </ScrollView>
            {reviews.loading ? <Skeleton style={{ height: 90, borderRadius: 18 }} /> : null}
            {!reviews.loading && shownReviews.length === 0 ? (
              <T size={14} color={C.muted}>
                {filter ? 'No reviews from these travellers yet.' : 'No reviews yet.'}
              </T>
            ) : null}
            {shownReviews.slice(0, 6).map((r) => (
              <View key={r.id} style={styles.review}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <View style={styles.avatar}>
                    <T size={14} weight="700" color={C.white}>
                      {r.author_name.slice(0, 1)}
                    </T>
                  </View>
                  <View style={{ flex: 1 }}>
                    <T size={13} weight="700">
                      {r.author_name}
                    </T>
                    <T size={12} color={C.faint}>
                      {[r.traveller_type ? TRAVELLER[r.traveller_type as keyof typeof TRAVELLER] : null, ago(r.created_at)].filter(Boolean).join(' · ')}
                    </T>
                  </View>
                  <Stars rating={r.rating} />
                </View>
                <T size={14} color="#334155" style={{ lineHeight: 20 }}>
                  {r.body}
                </T>
              </View>
            ))}
          </FadeIn>

          {s.lat != null && s.lng != null ? (
            <FadeIn index={6} style={styles.location}>
              <View style={{ height: 140 }} pointerEvents="none">
                <MapView
                  style={StyleSheet.absoluteFill}
                  liteMode
                  scrollEnabled={false}
                  zoomEnabled={false}
                  rotateEnabled={false}
                  pitchEnabled={false}
                  initialRegion={{ latitude: s.lat, longitude: s.lng, latitudeDelta: 0.02, longitudeDelta: 0.02 }}
                >
                  <Marker coordinate={{ latitude: s.lat, longitude: s.lng }} pinColor={C.primary} />
                </MapView>
              </View>
              <View style={{ padding: 12, gap: 8 }}>
                <T size={14} weight="700">
                  {s.address}
                </T>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <PressableScale
                    outerStyle={{ flex: 1 }}
                    onPress={() => router.navigate({ pathname: '/map', params: { dest: s.destination_slug ?? '', focus: `stay:${s.id}` } })}
                    style={[styles.btn, { backgroundColor: C.soft, borderColor: C.soft }]}
                  >
                    <T size={14} weight="700" color={C.primary}>
                      See on map
                    </T>
                  </PressableScale>
                  <PressableScale outerStyle={{ flex: 1 }} onPress={() => messagePlace(s.id, (m) => toast(m, 'error'))} style={styles.btn}>
                    <T size={14} weight="700">
                      Message host
                    </T>
                  </PressableScale>
                </View>
              </View>
            </FadeIn>
          ) : null}

          <FadeIn index={7} style={styles.card}>
            <T size={15} weight="800">
              Good to know
            </T>
            {[
              ['Check-in', `from ${hhmm(s.check_in_time)}`],
              ['Check-out', `by ${hhmm(s.check_out_time)}`],
              ['Cancellation', POLICY[s.cancellation]],
              ['Pay with', 'Held safely by Romoa until your stay'],
            ].map(([l, v]) => (
              <View key={l} style={styles.between}>
                <T size={13} color={C.muted}>
                  {l}
                </T>
                <T size={13} weight="700" color={l === 'Cancellation' && s.cancellation !== 'non_refundable' ? C.green : C.ink} style={{ flexShrink: 1, textAlign: 'right' }}>
                  {v}
                </T>
              </View>
            ))}
          </FadeIn>
        </View>
      </Animated.ScrollView>

      <View style={[styles.topBar, { top: insets.top + 8 }]}>
        <RoundButton icon="chevron-back" label="Back" light onPress={() => (router.canGoBack() ? router.back() : router.replace('/book'))} />
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <RoundButton
            icon="share-outline"
            label="Share"
            light
            onPress={() => Share.share({ message: `${s.name} in ${s.address} — on Romoa` }).catch(() => undefined)}
          />
          <RoundButton icon={isSaved ? 'bookmark' : 'bookmark-outline'} label={isSaved ? 'Saved' : 'Save'} light onPress={toggleSave} />
        </View>
      </View>

      <View style={[styles.bottom, { paddingBottom: Math.max(insets.bottom, 14) + 12 }]}>
        <View style={styles.bottomInner}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <T size={20} weight="800">
              {room ? money(shownTotal, s.currency) : '—'}{' '}
              <T size={13} color={C.muted}>
                total{room && approx(shownTotal, s.currency) ? ` ${approx(shownTotal, s.currency)}` : ''}
              </T>
            </T>
            <T size={12} color={C.muted} lines={1}>
              {room
                ? `${room.name} · ${nights} ${nights === 1 ? 'night' : 'nights'}${extras.length ? ` · ${extras.length} extra${extras.length > 1 ? 's' : ''}` : ''}`
                : avail.loading
                  ? 'Checking rooms…'
                  : 'No room free for these dates'}
            </T>
          </View>
          <PressableScale
            onPress={() => messagePlace(s.id, (m) => toast(m, 'error'))}
            accessibilityRole="button"
            accessibilityLabel="Message this place"
            style={styles.msgBtn}
          >
            <Ionicons name="chatbubble-ellipses-outline" size={22} color={C.primary} />
          </PressableScale>
          <PressableScale haptic="firm" onPress={doBook} disabled={!room || booking} style={styles.bookBtn}>
            <T size={15} weight="700" color={C.white}>
              {booking ? 'Booking…' : 'Book this stay'}
            </T>
          </PressableScale>
        </View>
      </View>
    </View>
  );
}

/** Updates the place has shared. Each one shows only until the date the place picked. */
function FromTheHotel({ name, updates }: { name: string; updates: StayUpdate[] }) {
  const [all, setAll] = useState(false);
  const when = (d: string) => new Date(`${d.slice(0, 10)}T00:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  const posted = (d: string) => {
    const days = Math.floor((Date.now() - new Date(d).getTime()) / 86_400_000);
    return days <= 0 ? 'Posted today' : days === 1 ? 'Posted yesterday' : `Posted ${days} days ago`;
  };
  const LOOK: Record<string, { tag: string; ink: string; tint: string; bg: string; edge: string }> = {
    full: { tag: 'IMPORTANT', ink: '#7A4B00', tint: '#FFFFFF', bg: '#FFF4CC', edge: '#FFD966' },
    closed: { tag: 'IMPORTANT', ink: '#7A4B00', tint: '#FFFFFF', bg: '#FFF4CC', edge: '#FFD966' },
    offer: { tag: 'OFFER', ink: '#15803D', tint: '#DCFCE7', bg: '#F8FAFC', edge: C.line },
    event: { tag: 'EVENT', ink: '#1D4ED8', tint: '#EEF4FF', bg: '#F8FAFC', edge: C.line },
    news: { tag: 'NEW', ink: '#1D4ED8', tint: '#EEF4FF', bg: '#F8FAFC', edge: C.line },
  };
  const shown = all ? updates : updates.slice(0, 2);
  return (
    <FadeIn style={styles.hotelBox}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <View style={styles.hotelIcon}>
          <Ionicons name="megaphone-outline" size={18} color={C.primary} />
        </View>
        <View style={{ flex: 1 }}>
          <T size={15} weight="800">
            From the hotel
          </T>
          <T size={12} color={C.faint} lines={1}>
            What {name} wants you to know now
          </T>
        </View>
        <T size={12} weight="700" color={C.muted}>
          {updates.length} active
        </T>
      </View>
      {shown.map((u) => {
        const look = LOOK[u.kind] ?? LOOK.news;
        const full = u.kind === 'full';
        const text =
          full && u.full_from && u.full_to
            ? `Fully booked ${when(u.full_from)} to ${when(u.full_to)}.${u.next_free ? ` Next free night: ${when(u.next_free)}.` : ''}`
            : u.body;
        const until = full ? u.full_to : u.show_until;
        return (
          <View key={u.id} style={[styles.hotelItem, { backgroundColor: look.bg, borderColor: look.edge }]}>
            <View style={[styles.hotelTag, { backgroundColor: look.tint }]}>
              <T size={11} weight="700" color={look.ink} style={{ letterSpacing: 0.3 }}>
                {look.tag}
              </T>
            </View>
            <T size={14} weight="600" style={{ lineHeight: 20 }}>
              {text}
            </T>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Ionicons name="time-outline" size={13} color={C.faint} />
              <T size={12} color={C.faint}>
                {posted(u.created_at)}
                {until ? ` · shows until ${when(until)}` : ''}
              </T>
            </View>
          </View>
        );
      })}
      {updates.length > 2 ? (
        <PressableScale onPress={() => setAll((a) => !a)} accessibilityRole="button" style={styles.hotelMore}>
          <T size={13} weight="700">
            {all ? 'Show less' : `See all ${updates.length} updates`}
          </T>
        </PressableScale>
      ) : null}
      <T size={12} color={C.faint} style={{ lineHeight: 17 }}>
        Each update shows only for the time the hotel chose, then it disappears. Romoa checks them before they go live.
      </T>
    </FadeIn>
  );
}

const styles = StyleSheet.create({
  hotelBox: { padding: 14, borderRadius: 20, backgroundColor: C.white, borderWidth: 1, borderColor: C.line, gap: 12 },
  hotelIcon: { width: 36, height: 36, borderRadius: 12, backgroundColor: '#EEF4FF', alignItems: 'center', justifyContent: 'center' },
  hotelItem: { padding: 12, borderRadius: 14, borderWidth: 1, gap: 6 },
  hotelTag: { alignSelf: 'flex-start', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8 },
  hotelMore: { height: 40, borderRadius: 12, borderWidth: 1.5, borderColor: C.edge, alignItems: 'center', justifyContent: 'center' },
  msgBtn: { width: 52, height: 52, borderRadius: 16, borderWidth: 1.5, borderColor: C.edge, backgroundColor: C.white, alignItems: 'center', justifyContent: 'center' },
  sun: { position: 'absolute', right: 50, top: '26%', width: 60, height: 60, borderRadius: 30, backgroundColor: '#FFF7ED', opacity: 0.85 },
  wave: { position: 'absolute', left: -40, right: -40, height: 90, borderRadius: 60, backgroundColor: 'rgba(255,255,255,0.3)' },
  slideTag: { position: 'absolute', left: 20, bottom: 56, paddingHorizontal: 10, height: 28, borderRadius: 10, backgroundColor: 'rgba(15,23,42,0.55)', justifyContent: 'center' },
  dots: { position: 'absolute', left: 0, right: 0, bottom: 38, flexDirection: 'row', justifyContent: 'center', gap: 6 },
  dotBar: { width: 8, height: 8, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.55)' },
  dotOn: { width: 22, backgroundColor: C.white },
  sheet: { marginTop: -22, borderTopLeftRadius: 26, borderTopRightRadius: 26, backgroundColor: C.page, padding: 20, paddingTop: 22, gap: 22 },
  amber: { paddingHorizontal: 9, paddingVertical: 4, borderRadius: 9, backgroundColor: C.amberSoft },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  card: { padding: 14, borderRadius: 20, backgroundColor: C.white, borderWidth: 1, borderColor: C.line, gap: 10 },
  fitGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  fitCell: { width: '48.5%', padding: 10, borderRadius: 14, backgroundColor: '#F8FAFC', gap: 2 },
  change: { height: 36, paddingHorizontal: 12, borderRadius: 12, backgroundColor: C.soft, justifyContent: 'center' },
  bleed: { marginHorizontal: -20 },
  days: { paddingHorizontal: 20, gap: 8 },
  day: { width: 58, paddingVertical: 10, borderRadius: 16, borderWidth: 1, borderColor: C.line, alignItems: 'center', backgroundColor: C.white },
  dayOn: { backgroundColor: C.primary, borderColor: C.primary },
  option: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 18, borderWidth: 2, borderColor: C.line, backgroundColor: C.white },
  optionOn: { borderColor: C.primary },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: C.edge, alignItems: 'center', justifyContent: 'center' },
  radioDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: C.primary },
  extra: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 18, backgroundColor: C.white, borderWidth: 1, borderColor: C.line },
  extraIcon: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  addBtn: { height: 40, minWidth: 76, paddingHorizontal: 12, borderRadius: 12, backgroundColor: C.soft, alignItems: 'center', justifyContent: 'center' },
  amenities: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  amenity: { width: '31.6%', paddingVertical: 12, paddingHorizontal: 6, borderRadius: 16, backgroundColor: C.white, borderWidth: 1, borderColor: C.line, alignItems: 'center', gap: 6 },
  review: { padding: 12, borderRadius: 18, backgroundColor: C.white, borderWidth: 1, borderColor: C.line, gap: 6 },
  avatar: { width: 34, height: 34, borderRadius: 17, backgroundColor: '#94A3B8', alignItems: 'center', justifyContent: 'center' },
  location: { borderRadius: 20, backgroundColor: C.white, borderWidth: 1, borderColor: C.line, overflow: 'hidden' },
  btn: { height: 42, borderRadius: 12, borderWidth: 1.5, borderColor: C.edge, alignItems: 'center', justifyContent: 'center' },
  topBar: { position: 'absolute', left: 20, right: 20, flexDirection: 'row', justifyContent: 'space-between' },
  bottom: { position: 'absolute', left: 0, right: 0, bottom: 0, borderTopWidth: 1, borderTopColor: C.line, backgroundColor: 'rgba(255,255,255,0.97)' },
  bottomInner: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingTop: 14, paddingHorizontal: 20 },
  bookBtn: { height: 52, paddingHorizontal: 20, borderRadius: 16, backgroundColor: C.ink, alignItems: 'center', justifyContent: 'center' },
});

import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Animated, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ApiError, api, errorMessage } from '../../src/api';
import { useAuth } from '../../src/auth';
import { FitRing } from '../../src/FitRing';
import { KIND, POLICY, addDays, dayName, hhmm, isoDate, money, monthName, needInfo } from '../../src/format';
import type { RoomAvailability } from '../../src/types';
import {
  BottomBar,
  Button,
  C,
  Card,
  ErrorState,
  FadeIn,
  H3,
  Loading,
  PressableScale,
  RoundButton,
  Scene,
  Stepper,
  T,
} from '../../src/ui';
import { useAsync } from '../../src/useAsync';

const HERO = 340;
const DAYS_AHEAD = 60;

export default function StayScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user, needs } = useAuth();
  const insets = useSafeAreaInsets();
  const scrollY = useRef(new Animated.Value(0)).current;

  const today = useMemo(() => addDays(new Date(), 0), []);
  const [checkIn, setCheckIn] = useState(() => addDays(today, 1));
  const [nights, setNights] = useState(2);
  const [guests, setGuests] = useState(2);
  const [roomId, setRoomId] = useState<string | null>(null);
  const [extras, setExtras] = useState<string[]>([]);
  const [saved, setSaved] = useState(false);
  const [booking, setBooking] = useState(false);

  const ci = isoDate(checkIn);
  const co = isoDate(addDays(checkIn, nights));

  const stay = useAsync(() => api.stay(id, needs), [id, needs.join(',')]);
  const avail = useAsync<RoomAvailability[]>(() => api.availability(id, ci, co), [id, ci, co]);

  const rooms = stay.data?.rooms ?? [];
  const freeById = useMemo(() => new Map((avail.data ?? []).map((r) => [r.room_id, r.free])), [avail.data]);
  const room = rooms.find((r) => r.id === roomId) ?? null;

  // Pick the first room that fits the group and is free, and drop a choice that no longer works.
  useEffect(() => {
    if (!rooms.length || !avail.data) return;
    const ok = (r: (typeof rooms)[number]) => r.sleeps >= guests && (freeById.get(r.id) ?? 0) > 0;
    if (!room || !ok(room)) setRoomId(rooms.find(ok)?.id ?? null);
  }, [rooms, avail.data, guests, freeById, room]);

  const maxGuests = Math.max(1, ...rooms.map((r) => r.sleeps));
  const extrasCents = (stay.data?.extras ?? []).filter((e) => extras.includes(e.id)).reduce((s, e) => s + e.price_cents, 0);
  const total = room ? room.price_cents * nights + extrasCents : 0;

  // The total counts to its new value whenever it changes.
  const totalAnim = useRef(new Animated.Value(0)).current;
  const [shownTotal, setShownTotal] = useState(0);
  useEffect(() => {
    const listener = totalAnim.addListener(({ value }) => setShownTotal(Math.round(value)));
    Animated.timing(totalAnim, { toValue: total, duration: 450, useNativeDriver: false }).start();
    return () => totalAnim.removeListener(listener);
  }, [total, totalAnim]);

  if (stay.loading) return <Loading />;
  if (stay.error || !stay.data) {
    return (
      <View style={{ flex: 1, paddingTop: insets.top }}>
        <View style={{ padding: 20 }}>
          <RoundButton icon="chevron-back" label="Back" onPress={() => router.back()} />
        </View>
        <ErrorState message={stay.error?.message ?? 'Stay not found.'} onRetry={() => stay.reload()} />
      </View>
    );
  }
  const s = stay.data;

  const book = async () => {
    if (!user) {
      router.push('/log-in');
      return;
    }
    if (!room) return;
    setBooking(true);
    try {
      const b = await api.createBooking({ room_id: room.id, check_in: ci, check_out: co, guests, extras });
      router.push(`/booking/${b.id}`);
    } catch (e) {
      if (e instanceof ApiError && e.code === 'room_unavailable') avail.reload();
      Alert.alert('Could not book', errorMessage(e));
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
    <View style={{ flex: 1, backgroundColor: C.white }}>
      <Animated.ScrollView
        showsVerticalScrollIndicator={false}
        scrollEventThrottle={16}
        onScroll={Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], { useNativeDriver: true })}
        contentContainerStyle={{ paddingBottom: insets.bottom + 130 }}
      >
        <Animated.View style={[{ height: HERO }, heroStyle]}>
          <Scene uri={s.photos[0]?.url} seed={s.destination_slug ?? s.name} style={StyleSheet.absoluteFill}>
            <LinearGradient colors={['rgba(15,23,42,0.3)', 'transparent']} style={[StyleSheet.absoluteFill, { bottom: '60%' }]} />
          </Scene>
          {s.photos.length ? (
            <View style={styles.photoTag}>
              <T size={12} weight="500" color={C.white}>
                Photos by {s.name} · {s.photos.length}
              </T>
            </View>
          ) : null}
        </Animated.View>

        <View style={styles.sheet}>
          <FadeIn style={{ gap: 6 }}>
            <T size={28} weight="700" style={{ lineHeight: 34, letterSpacing: -0.4 }}>
              {s.name}
            </T>
            <T color={C.muted}>
              {KIND[s.kind] ?? s.kind} · {s.address}
            </T>
            {s.status === 'verified' ? (
              <View style={styles.verified}>
                <Ionicons name="shield-checkmark" size={16} color={C.green} />
                <T size={13} weight="500" color={C.green}>
                  Verified by Romoa · Details posted by the hotel
                </T>
              </View>
            ) : null}
          </FadeIn>

          <FadeIn index={1}>
            <View style={styles.fitBox}>
              {s.fit != null ? (
                <>
                  <View style={styles.fitHead}>
                    <FitRing value={s.fit} />
                    <View style={{ flex: 1 }}>
                      <T size={17} weight="700" color={C.blueDark}>
                        {s.fit}% fit for you
                      </T>
                      <T size={13} color={C.muted}>
                        {s.needs_verified ? 'Checked in person by Romoa' : 'As described by the hotel'}
                      </T>
                    </View>
                  </View>
                  <View style={styles.fitGrid}>
                    {s.fit_items.map((f) => (
                      <View key={f.need} style={styles.fitItem}>
                        <Ionicons name={f.met ? 'checkmark' : 'close'} size={15} color={f.met ? C.green : '#B45309'} />
                        <T size={13} color={f.met ? C.ink : C.muted} style={{ flex: 1 }}>
                          {f.met ? needInfo(f.need).met : needInfo(f.need).unmet}
                        </T>
                      </View>
                    ))}
                  </View>
                </>
              ) : (
                <T color={C.body}>Pick your needs on Home to see how well this stay fits you.</T>
              )}
            </View>
          </FadeIn>

          {s.about ? (
            <FadeIn index={2} style={{ gap: 6 }}>
              <H3>About this stay</H3>
              <T color={C.body} style={{ lineHeight: 22 }}>
                {s.about}
              </T>
            </FadeIn>
          ) : null}

          <FadeIn index={3} style={{ gap: 10 }}>
            <H3>When</H3>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.bleed} contentContainerStyle={styles.days}>
              {Array.from({ length: DAYS_AHEAD }, (_, i) => addDays(today, i)).map((d) => {
                const on = isoDate(d) === ci;
                return (
                  <PressableScale
                    key={isoDate(d)}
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
            <View style={styles.stepRow}>
              <T weight="600">Nights</T>
              <Stepper label="nights" value={nights} min={1} max={30} onChange={setNights} />
            </View>
            <View style={styles.stepRow}>
              <T weight="600">Guests</T>
              <Stepper label="guests" value={guests} min={1} max={maxGuests} onChange={setGuests} />
            </View>
          </FadeIn>

          <FadeIn index={4} style={{ gap: 10 }}>
            <H3>Choose a room</H3>
            {avail.error ? <ErrorState message={avail.error.message} onRetry={() => avail.reload()} /> : null}
            {rooms.map((r) => {
              const free = freeById.get(r.id);
              const fits = r.sleeps >= guests;
              const disabled = !fits || free === 0;
              const on = r.id === roomId;
              return (
                <PressableScale
                  key={r.id}
                  disabled={disabled}
                  onPress={() => setRoomId(r.id)}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: on, disabled }}
                  style={[styles.option, on ? styles.optionOn : null]}
                >
                  <View style={[styles.dot, on ? styles.dotOn : null]}>{on ? <Ionicons name="checkmark" size={13} color={C.white} /> : null}</View>
                  <View style={{ flex: 1, gap: 2 }}>
                    <T weight="700">{r.name}</T>
                    <T size={13} color={C.muted}>
                      Sleeps {r.sleeps}
                      {!fits ? ' · too small for your group' : free === 0 ? ' · fully booked' : free != null && free <= 2 ? ` · only ${free} left` : ''}
                    </T>
                  </View>
                  <View style={{ alignItems: 'flex-end' }}>
                    <T weight="700">{money(r.price_cents, s.currency)}</T>
                    <T size={12} color={C.muted}>
                      a night
                    </T>
                  </View>
                </PressableScale>
              );
            })}
          </FadeIn>

          {s.extras.length ? (
            <FadeIn index={5} style={{ gap: 10 }}>
              <H3>Add from the hotel</H3>
              {s.extras.map((e) => {
                const on = extras.includes(e.id);
                return (
                  <PressableScale
                    key={e.id}
                    onPress={() => setExtras(on ? extras.filter((x) => x !== e.id) : [...extras, e.id])}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: on }}
                    style={[styles.option, on ? styles.optionOn : null]}
                  >
                    <View style={[styles.dot, { borderRadius: 7 }, on ? styles.dotOn : null]}>
                      {on ? <Ionicons name="checkmark" size={13} color={C.white} /> : null}
                    </View>
                    <T weight="600" style={{ flex: 1 }}>
                      {e.name}
                    </T>
                    <T color={C.muted}>+{money(e.price_cents, s.currency)}</T>
                  </PressableScale>
                );
              })}
            </FadeIn>
          ) : null}

          <FadeIn index={6}>
            <Card style={{ padding: 16, gap: 6 }}>
              <H3>House rules</H3>
              <T color={C.body}>
                Check-in from {hhmm(s.check_in_time)} · Check-out by {hhmm(s.check_out_time)}
              </T>
              <T color={C.body}>{POLICY[s.cancellation]}</T>
            </Card>
          </FadeIn>
        </View>
      </Animated.ScrollView>

      <View style={[styles.topBar, { top: insets.top + 8 }]}>
        <RoundButton icon="chevron-back" label="Back" light onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
        <RoundButton icon={saved ? 'heart' : 'heart-outline'} label={saved ? 'Saved' : 'Save'} light onPress={() => setSaved(!saved)} />
      </View>

      <BottomBar>
        <View style={{ flexShrink: 1 }}>
          <T size={18} weight="700">
            {room ? money(shownTotal, s.currency) : '—'}{' '}
            <T size={13} color={C.muted}>
              total
            </T>
          </T>
          <T size={12} color={C.muted} lines={1}>
            {room ? `${nights} night${nights > 1 ? 's' : ''} · held until check-in` : avail.loading ? 'Checking rooms…' : 'No room free for these dates'}
          </T>
        </View>
        <Button title={user ? 'Book' : 'Sign in to book'} onPress={book} loading={booking} disabled={!room} style={{ paddingHorizontal: 26 }} />
      </BottomBar>
    </View>
  );
}

const styles = StyleSheet.create({
  photoTag: { position: 'absolute', left: 20, bottom: 48, paddingHorizontal: 12, height: 28, borderRadius: 999, backgroundColor: 'rgba(15,23,42,0.45)', justifyContent: 'center' },
  sheet: { marginTop: -32, borderTopLeftRadius: 32, borderTopRightRadius: 32, backgroundColor: C.white, padding: 20, paddingTop: 24, gap: 22 },
  verified: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  fitBox: { padding: 16, borderRadius: 20, backgroundColor: C.soft, borderWidth: 1, borderColor: C.softLine, gap: 14 },
  fitHead: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  fitGrid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 8 },
  fitItem: { width: '50%', flexDirection: 'row', alignItems: 'center', gap: 6, paddingRight: 8 },
  bleed: { marginHorizontal: -20 },
  days: { paddingHorizontal: 20, gap: 8 },
  day: { width: 58, paddingVertical: 10, borderRadius: 16, borderWidth: 1, borderColor: C.line, alignItems: 'center', backgroundColor: C.white },
  dayOn: { backgroundColor: C.blue, borderColor: C.blue },
  stepRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  option: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 16, borderWidth: 1, borderColor: C.line, backgroundColor: C.white },
  optionOn: { borderColor: C.blue, borderWidth: 2, padding: 13 },
  dot: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: '#CBD5E1', alignItems: 'center', justifyContent: 'center' },
  dotOn: { backgroundColor: C.blue, borderColor: C.blue },
  topBar: { position: 'absolute', left: 20, right: 20, flexDirection: 'row', justifyContent: 'space-between' },
});

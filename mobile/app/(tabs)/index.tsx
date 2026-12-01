import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useRef, useState } from 'react';
import { Alert, Animated, Platform, RefreshControl, ScrollView, StyleSheet, TextInput, View, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { api } from '../../src/api';
import { useAuth } from '../../src/auth';
import { KIND, addDays, dayName, hhmm, money, parseDate, shortDate } from '../../src/format';
import type { Booking, BookingDetail, DestinationCard, Interest, StayCard, StayDetail } from '../../src/types';
import { C, FadeIn, type IconName, PressableScale, T } from '../../src/ui';
import { useAsync } from '../../src/useAsync';

// ---------- small helpers ----------

function greeting(): string {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
}

function daysUntil(iso: string): number {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.round((parseDate(iso).getTime() - today.getTime()) / 86_400_000);
}

/** "14–17 Dec", or "30 Dec – 2 Jan" across months. */
function dateRange(a: string, b: string): string {
  const [x, y] = [shortDate(a).split(' '), shortDate(b).split(' ')];
  return x[2] === y[2] ? `${x[1]}–${y[1]} ${y[2]}` : `${x[1]} ${x[2]} – ${y[1]} ${y[2]}`;
}

const shadowSoft = Platform.select<ViewStyle>({
  ios: { shadowColor: C.primary, shadowOpacity: 0.08, shadowRadius: 10, shadowOffset: { width: 0, height: 8 } },
  default: { elevation: 2 },
}) as ViewStyle;
const shadowCard = Platform.select<ViewStyle>({
  ios: { shadowColor: C.ink, shadowOpacity: 0.14, shadowRadius: 14, shadowOffset: { width: 0, height: 14 } },
  default: { elevation: 6 },
}) as ViewStyle;
const shadowBlue = Platform.select<ViewStyle>({
  ios: { shadowColor: C.primary, shadowOpacity: 0.28, shadowRadius: 16, shadowOffset: { width: 0, height: 16 } },
  default: { elevation: 8 },
}) as ViewStyle;

const CARD_W = 236;
const CARD_GAP = 14;
const GRADIENTS: [string, string, string][] = [
  ['#7DD3FC', '#0EA5E9', '#1D4ED8'],
  ['#99F6E4', '#14B8A6', '#0F766E'],
  ['#FBCFE8', '#F472B6', '#9D174D'],
  ['#FDE68A', '#F59E0B', '#B45309'],
];

const TREND_CHIPS: { key: 'you' | Interest; label: string }[] = [
  { key: 'you', label: 'For you' },
  { key: 'beach', label: 'Beaches' },
  { key: 'nature', label: 'Nature' },
  { key: 'culture', label: 'Culture' },
  { key: 'spa', label: 'Spa' },
];

const QUICK: { label: string; icon: IconName; tile: string; ink: string; go: () => void }[] = [
  { label: 'Stays', icon: 'bed-outline', tile: C.sky, ink: C.primary, go: () => router.navigate('/book') },
  { label: 'Services', icon: 'flower-outline', tile: '#EDE9FE', ink: '#6D28D9', go: () => router.navigate({ pathname: '/book', params: { focus: 'services' } }) },
  { label: 'Photo spots', icon: 'camera-outline', tile: C.amberSoft, ink: C.amberInk, go: () => router.navigate({ pathname: '/map', params: { cat: 'photo' } }) },
  { label: 'Near me', icon: 'navigate-outline', tile: '#DCFCE7', ink: '#15803D', go: () => router.navigate({ pathname: '/map', params: { near: '1' } }) },
];

function Pill({ label, on, onPress, small }: { label: string; on: boolean; onPress: () => void; small?: boolean }) {
  return (
    <PressableScale
      onPress={onPress}
      haptic="select"
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      style={[small ? styles.pillSmall : styles.pill, on ? styles.pillOn : null]}
    >
      <T size={small ? 13 : 14} weight={on ? '700' : '600'} color={on ? C.white : C.ink}>
        {label}
      </T>
    </PressableScale>
  );
}

function SectionHead({ title, sub, action, onAction, icon }: { title: string; sub?: string; action?: string; onAction?: () => void; icon?: boolean }) {
  return (
    <View style={[styles.between, { paddingHorizontal: 24, alignItems: sub ? 'flex-end' : 'center' }]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
        {icon ? (
          <View style={styles.flame}>
            <Ionicons name="flame" size={16} color="#EA580C" />
          </View>
        ) : null}
        <View style={{ gap: 2, flex: 1 }}>
          <T size={19} weight="700" style={{ letterSpacing: -0.3 }}>
            {title}
          </T>
          {sub ? (
            <T size={13} color={C.muted}>
              {sub}
            </T>
          ) : null}
        </View>
      </View>
      {action ? (
        <PressableScale onPress={onAction} accessibilityRole="link" style={{ minHeight: 32, justifyContent: 'center' }}>
          <T size={14} weight="700" color={C.primary}>
            {action}
          </T>
        </PressableScale>
      ) : null}
    </View>
  );
}

// ---------- sections ----------

function NextTrip({ trip, stay }: { trip: Booking; stay: StayDetail | null }) {
  const days = daysUntil(trip.check_in);
  const when =
    trip.status === 'checked_in' ? 'Happening now' : days <= 0 ? 'Today' : days === 1 ? 'Tomorrow' : `in ${days} days`;
  const paid = trip.status === 'held' || trip.status === 'checked_in';
  const badge =
    trip.status === 'checked_in'
      ? 'Checked in'
      : paid
        ? `Paid · ${stay?.cancellation === 'non_refundable' ? 'non-refundable' : 'free cancellation'}`
        : 'Waiting for payment';
  return (
    <PressableScale onPress={() => router.push(`/booking/${trip.id}`)} accessibilityRole="button" style={{ marginHorizontal: 24 }}>
      <LinearGradient colors={['#1D4ED8', '#2563EB', '#38BDF8']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.trip, shadowBlue]}>
        <View style={styles.tripCircle} />
        <View style={styles.between}>
          <T size={12} weight="700" color="rgba(255,255,255,0.85)" style={{ letterSpacing: 0.6 }}>
            YOUR NEXT TRIP
          </T>
          <View style={styles.tripWhen}>
            <T size={12} weight="700" color={C.white}>
              {when}
            </T>
          </View>
        </View>
        <View style={{ gap: 4 }}>
          <T size={20} weight="700" color={C.white} style={{ letterSpacing: -0.4 }}>
            {trip.business_name}
          </T>
          <T size={14} color="rgba(255,255,255,0.9)">
            {dateRange(trip.check_in, trip.check_out)} · {trip.guests} {trip.guests === 1 ? 'guest' : 'guests'}
          </T>
        </View>
        <View style={styles.between}>
          <View style={styles.tripBadge}>
            <Ionicons name={paid ? 'checkmark' : 'time-outline'} size={14} color={paid ? '#15803D' : C.amberInk} />
            <T size={12} weight="700" color={paid ? '#15803D' : C.amberInk}>
              {badge}
            </T>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
            <T size={14} weight="700" color={C.white}>
              View
            </T>
            <Ionicons name="chevron-forward" size={16} color={C.white} />
          </View>
        </View>
      </LinearGradient>
    </PressableScale>
  );
}

function TrendCard({ d, index, x }: { d: DestinationCard; index: number; x: Animated.Value }) {
  const g = GRADIENTS[index % GRADIENTS.length];
  const step = CARD_W + CARD_GAP;
  const scale = x.interpolate({
    inputRange: [(index - 1) * step, index * step, (index + 1) * step],
    outputRange: [0.96, 1, 0.96],
    extrapolate: 'clamp',
  });
  const fit =
    d.fit_count && d.fit_count > 0
      ? `${d.fit_count} ${d.fit_count === 1 ? 'stay fits' : 'stays fit'} you`
      : `${d.stay_count} ${d.stay_count === 1 ? 'stay' : 'stays'}`;
  return (
    <Animated.View style={{ transform: [{ scale }] }}>
      <PressableScale
        onPress={() => router.push(`/destination/${d.slug}`)}
        accessibilityRole="button"
        accessibilityLabel={`${d.name}, ${d.country}. ${fit}`}
        style={[styles.trend, shadowCard]}
      >
        <LinearGradient colors={g} start={{ x: 0.3, y: 0 }} end={{ x: 0.7, y: 1 }} style={StyleSheet.absoluteFill} />
        <View style={styles.trendCircle} />
        <LinearGradient colors={['rgba(15,23,42,0)', 'rgba(15,23,42,0.55)']} style={styles.trendShade} />
        <View style={styles.rank}>
          <Ionicons name="trending-up" size={13} color={C.white} />
          <T size={12} weight="700" color={C.white}>
            #{index + 1}
          </T>
        </View>
        <View style={styles.trendText}>
          <T size={24} weight="700" color={C.white} style={{ letterSpacing: -0.6, lineHeight: 28 }}>
            {d.name}
          </T>
          <T size={14} weight="500" color="rgba(255,255,255,0.92)">
            {d.country}
          </T>
          <View style={styles.fitPill}>
            <T size={12} weight="700" color={C.amberInk}>
              {fit}
            </T>
          </View>
        </View>
      </PressableScale>
    </Animated.View>
  );
}

function Trending({ places, interests }: { places: DestinationCard[]; interests: Interest[] }) {
  const [chip, setChip] = useState<'you' | Interest>('you');
  const x = useRef(new Animated.Value(0)).current;
  const scroller = useRef<ScrollView>(null);

  const list = useMemo(() => {
    if (chip !== 'you') return places.filter((d) => d.interests.includes(chip));
    // "For you": keep the trending order, but lift places that match what you love.
    const score = (d: DestinationCard) => d.interests.filter((i) => interests.includes(i)).length;
    return [...places].sort((a, b) => score(b) - score(a));
  }, [chip, places, interests]);

  const pick = (k: 'you' | Interest) => {
    setChip(k);
    scroller.current?.scrollTo({ x: 0, animated: false });
    x.setValue(0);
  };

  return (
    <View style={{ gap: 12 }}>
      <SectionHead title="Trending destinations" icon action="See all" onAction={() => router.navigate('/explore')} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: 24 }}>
        {TREND_CHIPS.map((c) => (
          <Pill key={c.key} label={c.label} on={chip === c.key} onPress={() => pick(c.key)} />
        ))}
      </ScrollView>
      {list.length ? (
        <Animated.ScrollView
          key={chip}
          ref={scroller}
          horizontal
          showsHorizontalScrollIndicator={false}
          snapToInterval={CARD_W + CARD_GAP}
          decelerationRate="fast"
          scrollEventThrottle={16}
          onScroll={Animated.event([{ nativeEvent: { contentOffset: { x } } }], { useNativeDriver: true })}
          contentContainerStyle={{ gap: CARD_GAP, paddingHorizontal: 24, paddingTop: 2, paddingBottom: 12 }}
        >
          {list.map((d, i) => (
            <FadeIn key={d.slug} index={i}>
              <TrendCard d={d} index={i} x={x} />
            </FadeIn>
          ))}
        </Animated.ScrollView>
      ) : (
        <View style={[styles.emptyRow, { marginHorizontal: 24 }]}>
          <T color={C.muted}>No destinations for this yet. More are coming.</T>
        </View>
      )}
    </View>
  );
}

function Plan({ trip, detail, stay }: { trip: Booking; detail: BookingDetail | null; stay: StayDetail | null }) {
  const start = parseDate(trip.check_in);
  const total = Math.min(trip.nights + 1, 8);
  const [day, setDay] = useState(0);
  const pickup = detail?.extras.find((e) => /pickup/i.test(e.name));
  const extras = (detail?.extras ?? []).filter((e) => e !== pickup);

  const items: { time: string; title: string; sub: string; gold?: boolean }[] = [];
  if (day === 0) {
    items.push({
      time: stay ? hhmm(stay.check_in_time) : 'Check-in',
      title: `Check in at ${trip.business_name}`,
      sub: [pickup ? 'Airport pickup booked' : null, trip.room_name, `${trip.guests} ${trip.guests === 1 ? 'guest' : 'guests'}`]
        .filter(Boolean)
        .join(' · '),
    });
    for (const e of extras) items.push({ time: 'Added', title: e.name, sub: 'Booked with your stay', gold: true });
  }
  if (day === total - 1) {
    items.push({ time: stay ? hhmm(stay.check_out_time) : 'Check-out', title: 'Check out', sub: 'Have a safe trip home' });
  }

  return (
    <View style={{ gap: 12 }}>
      <SectionHead title="Your plan" action="Trip details" onAction={() => router.push(`/booking/${trip.id}`)} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: 24 }}>
        {Array.from({ length: total }, (_, i) => {
          const on = i === day;
          return (
            <PressableScale
              key={i}
              onPress={() => setDay(i)}
              haptic="select"
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              style={[styles.dayChip, on ? styles.dayChipOn : null]}
            >
              <T size={11} weight="600" color={on ? C.edge : '#64748B'}>
                {dayName(addDays(start, i))}
              </T>
              <T size={14} weight="700" color={on ? C.white : C.ink}>
                Day {i + 1}
              </T>
            </PressableScale>
          );
        })}
      </ScrollView>
      <FadeIn key={day} style={styles.planCard}>
        {items.length ? (
          items.map((it, i) => (
            <View key={`${it.title}-${i}`} style={[styles.planRow, i < items.length - 1 ? styles.planLine : null]}>
              <T size={13} weight="700" color={it.gold ? '#B45309' : C.primary} style={{ width: 52 }}>
                {it.time}
              </T>
              <View style={{ flex: 1, gap: 2 }}>
                <T size={14} weight="700">
                  {it.title}
                </T>
                <T size={13} color={C.muted}>
                  {it.sub}
                </T>
              </View>
            </View>
          ))
        ) : (
          <View style={styles.planRow}>
            <T size={14} color={C.muted}>
              Nothing planned for this day yet.
            </T>
          </View>
        )}
        <PressableScale onPress={() => router.navigate('/profile')} accessibilityRole="button" style={styles.addRow}>
          <T size={14} weight="700" color={C.primary}>
            + Add to Day {day + 1}
          </T>
        </PressableScale>
      </FadeIn>
    </View>
  );
}

function PlaceRow({ s }: { s: StayCard }) {
  const facts = [KIND[s.kind] ?? 'Stay', s.distance_km != null ? `${s.distance_km.toFixed(1)} km` : null].filter(Boolean).join(' · ');
  return (
    <PressableScale onPress={() => router.push(`/stay/${s.id}`)} accessibilityRole="button" style={styles.placeRow}>
      <View style={[styles.placeTile, { backgroundColor: C.sky }]}>
        <Ionicons name="bed-outline" size={22} color={C.primary} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <T size={15} weight="700" lines={1}>
          {s.name}
        </T>
        <T size={13} color={C.muted} lines={1}>
          {facts}
        </T>
      </View>
      <View style={[styles.badge, { backgroundColor: s.fit != null ? C.amberSoft : C.soft }]}>
        <T size={12} weight="700" color={s.fit != null ? C.amberInk : C.primary}>
          {s.fit != null ? `${s.fit} fit` : `from ${money(s.from_price_cents, s.currency)}`}
        </T>
      </View>
    </PressableScale>
  );
}

function Around({ title, sub, stays, slug, near }: { title: string; sub: string; stays: StayCard[]; slug?: string | null; near?: { lat: number; lng: number } | null }) {
  const [kind, setKind] = useState<'all' | 'stays' | 'photo' | 'services'>('all');
  const extra = useAsync(
    () => (slug && (kind === 'photo' || kind === 'services') ? api.map(slug, near) : Promise.resolve(null)),
    [slug, kind === 'photo' || kind === 'services', near?.lat, near?.lng],
  );
  return (
    <View style={{ gap: 12 }}>
      <SectionHead title={title} sub={sub} action="See all" onAction={() => router.navigate({ pathname: '/map', params: { near: '1', ...(slug ? { dest: slug } : {}) } })} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: 24 }}>
        <Pill small label="All" on={kind === 'all'} onPress={() => setKind('all')} />
        <Pill small label="Stays" on={kind === 'stays'} onPress={() => setKind('stays')} />
        <Pill small label="Photo spots" on={kind === 'photo'} onPress={() => setKind('photo')} />
        <Pill small label="Services" on={kind === 'services'} onPress={() => setKind('services')} />
      </ScrollView>
      <FadeIn key={kind} style={{ gap: 8, paddingHorizontal: 24 }}>
        {kind === 'photo' ? (
          (extra.data?.places ?? []).filter((p) => p.kind === 'photo').slice(0, 5).map((p) => (
            <PressableScale
              key={p.id}
              onPress={() => router.navigate({ pathname: '/map', params: { dest: slug ?? '', focus: `place:${p.id}` } })}
              accessibilityRole="button"
              style={styles.placeRow}
            >
              <View style={[styles.placeTile, { backgroundColor: C.amberSoft }]}>
                <Ionicons name="camera-outline" size={22} color={C.amberInk} />
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <T size={15} weight="700" lines={1}>
                  {p.name}
                </T>
                <T size={13} color={C.muted} lines={1}>
                  {[p.best_time ? `Best ${p.best_time}` : null, p.distance_km != null ? `${p.distance_km.toFixed(1)} km` : null].filter(Boolean).join(' · ')}
                </T>
              </View>
            </PressableScale>
          ))
        ) : kind === 'services' ? (
          (extra.data?.services ?? []).slice(0, 5).map((v) => (
            <PressableScale key={v.id} onPress={() => router.push(`/service/${v.id}`)} accessibilityRole="button" style={styles.placeRow}>
              <View style={[styles.placeTile, { backgroundColor: '#EDE9FE' }]}>
                <Ionicons name="flower-outline" size={22} color="#6D28D9" />
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <T size={15} weight="700" lines={1}>
                  {v.name}
                </T>
                <T size={13} color={C.muted} lines={1}>
                  {[KIND[v.kind], v.distance_km != null ? `${v.distance_km.toFixed(1)} km` : null].filter(Boolean).join(' · ')}
                </T>
              </View>
              <View style={[styles.badge, { backgroundColor: C.soft }]}>
                <T size={12} weight="700" color={C.primary}>
                  from {money(v.from_price_cents, v.currency)}
                </T>
              </View>
            </PressableScale>
          ))
        ) : stays.length ? (
          stays.slice(0, 5).map((s) => <PlaceRow key={s.id} s={s} />)
        ) : (
          <View style={styles.emptyRow}>
            <T color={C.muted}>No other stays close by yet.</T>
          </View>
        )}
      </FadeIn>
    </View>
  );
}

// ---------- the screen ----------

export default function Home() {
  const { user } = useAuth();
  const insets = useSafeAreaInsets();
  const [query, setQuery] = useState('');
  const places = useAsync(() => api.destinations(), [user?.id, user?.needs.join(',')]);
  const trips = useAsync(() => api.bookings(), [user?.id]);

  const trip = useMemo(
    () =>
      (trips.data ?? [])
        .filter((b) => (b.status === 'held' || b.status === 'checked_in' || b.status === 'pending_payment') && daysUntil(b.check_out) >= 0)
        .sort((a, b) => a.check_in.localeCompare(b.check_in))[0],
    [trips.data],
  );

  // Everything Home needs about the next trip: the stay (times, place) and the booking (extras).
  const tripInfo = useAsync(async () => {
    if (!trip) return null;
    const [stay, detail] = await Promise.all([api.stay(trip.business_id), api.booking(trip.id)]);
    const around = stay.lat != null && stay.lng != null ? await api.nearby(stay.lat, stay.lng, 15) : [];
    return { stay, detail, around: around.filter((s) => s.id !== stay.id) };
  }, [trip?.id]);

  // With no trip yet, suggest the best fits in the top destination.
  const top = places.data?.[0];
  const picks = useAsync(async () => {
    if (trip || !top) return [];
    const list = await api.stays(top.slug);
    return [...list].sort((a, b) => (b.fit ?? 0) - (a.fit ?? 0));
  }, [trip?.id, top?.slug, user?.needs.join(',')]);

  // Refresh when coming back to Home (the first visit already loads).
  const firstFocus = useRef(true);
  useFocusEffect(
    useCallback(() => {
      if (firstFocus.current) {
        firstFocus.current = false;
        return;
      }
      trips.reload(true);
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []),
  );

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return (places.data ?? []).filter((d) => `${d.name} ${d.country} ${d.city}`.toLowerCase().includes(q)).slice(0, 5);
  }, [query, places.data]);

  const firstName = user?.full_name.split(' ')[0] ?? '';
  const refreshing = places.refreshing || trips.refreshing;

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: C.page }}
      contentContainerStyle={{ paddingTop: insets.top + 16, paddingBottom: insets.bottom + 130, gap: 22 }}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          tintColor={C.primary}
          onRefresh={() => {
            places.reload(true);
            trips.reload(true);
            tripInfo.reload(true);
          }}
        />
      }
    >
      <FadeIn style={[styles.between, { paddingHorizontal: 24 }]}>
        <View style={{ gap: 2 }}>
          <T size={14} weight="500" color={C.muted}>
            {greeting()}
          </T>
          <T size={26} weight="700" style={{ letterSpacing: -0.7, lineHeight: 32 }}>
            {firstName}
          </T>
        </View>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <PressableScale
            onPress={() => Alert.alert('Notifications', "You're all caught up.")}
            accessibilityRole="button"
            accessibilityLabel="Notifications"
            style={styles.bell}
          >
            <Ionicons name="notifications-outline" size={20} color={C.ink} />
          </PressableScale>
          <PressableScale onPress={() => router.navigate('/profile')} accessibilityRole="button" accessibilityLabel="Your profile">
            <LinearGradient colors={[C.primary, '#38BDF8']} start={{ x: 0.2, y: 0 }} end={{ x: 0.8, y: 1 }} style={styles.avatar}>
              <T size={17} weight="700" color={C.white}>
                {firstName.slice(0, 1).toUpperCase() || 'R'}
              </T>
            </LinearGradient>
          </PressableScale>
        </View>
      </FadeIn>

      <FadeIn index={1} style={{ paddingHorizontal: 24, gap: 8, zIndex: 5 }}>
        <View style={[styles.search, shadowSoft]}>
          <Ionicons name="search" size={20} color={C.muted} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Where do you want to go?"
            placeholderTextColor="#64748B"
            style={styles.searchInput}
            returnKeyType="search"
            accessibilityLabel="Search destinations"
            onSubmitEditing={() => matches[0] && router.push(`/destination/${matches[0].slug}`)}
          />
          {query ? (
            <PressableScale onPress={() => setQuery('')} accessibilityLabel="Clear search" style={styles.clear}>
              <Ionicons name="close-circle" size={20} color={C.slate} />
            </PressableScale>
          ) : null}
          <PressableScale onPress={() => router.navigate('/explore')} accessibilityRole="button" accessibilityLabel="Filters" style={styles.filter}>
            <Ionicons name="options-outline" size={19} color={C.white} />
          </PressableScale>
        </View>
        {query.trim() ? (
          <FadeIn style={[styles.results, shadowSoft]}>
            {matches.length ? (
              matches.map((d) => (
                <PressableScale key={d.slug} onPress={() => router.push(`/destination/${d.slug}`)} style={styles.resultRow}>
                  <Ionicons name="location-outline" size={18} color={C.primary} />
                  <T weight="600" style={{ flex: 1 }}>
                    {d.name}
                  </T>
                  <T size={13} color={C.muted}>
                    {d.country}
                  </T>
                </PressableScale>
              ))
            ) : (
              <T color={C.muted} style={{ padding: 14 }}>
                No destination called “{query.trim()}” yet.
              </T>
            )}
          </FadeIn>
        ) : null}
      </FadeIn>

      {trip ? (
        <FadeIn index={2}>
          <NextTrip trip={trip} stay={tripInfo.data?.stay ?? null} />
        </FadeIn>
      ) : null}

      <FadeIn index={3}>
        {places.data ? (
          <Trending places={places.data} interests={user?.interests ?? []} />
        ) : places.error ? (
          <View style={[styles.emptyRow, { marginHorizontal: 24 }]}>
            <T color={C.muted}>Couldn't load destinations. Pull down to try again.</T>
          </View>
        ) : (
          <View style={{ flexDirection: 'row', gap: CARD_GAP, paddingHorizontal: 24 }}>
            <View style={[styles.trend, styles.skeleton]} />
            <View style={[styles.trend, styles.skeleton]} />
          </View>
        )}
      </FadeIn>

      <FadeIn index={4} style={styles.quick}>
        {QUICK.map((q) => (
          <PressableScale key={q.label} onPress={q.go} accessibilityRole="button" outerStyle={{ flex: 1 }} style={{ alignItems: 'center', gap: 8 }}>
            <View style={[styles.quickTile, { backgroundColor: q.tile }]}>
              <Ionicons name={q.icon} size={26} color={q.ink} />
            </View>
            <T size={13} weight="600">
              {q.label}
            </T>
          </PressableScale>
        ))}
      </FadeIn>

      {trip ? (
        <FadeIn index={5}>
          <Plan trip={trip} detail={tripInfo.data?.detail ?? null} stay={tripInfo.data?.stay ?? null} />
        </FadeIn>
      ) : null}

      {trip && tripInfo.data ? (
        <FadeIn index={6}>
          <Around
            title="Near your stay"
            sub={`Around ${trip.business_name}`}
            stays={tripInfo.data.around}
            slug={tripInfo.data.stay.destination_slug}
            near={tripInfo.data.stay.lat != null && tripInfo.data.stay.lng != null ? { lat: tripInfo.data.stay.lat, lng: tripInfo.data.stay.lng } : null}
          />
        </FadeIn>
      ) : !trip && top && picks.data?.length ? (
        <FadeIn index={5}>
          <Around title="Best fits for you" sub={`In ${top.name}, the top destination right now`} stays={picks.data} slug={top.slug} />
        </FadeIn>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  bell: { width: 44, height: 44, borderRadius: 22, borderWidth: 1, borderColor: C.line, backgroundColor: C.white, alignItems: 'center', justifyContent: 'center' },
  avatar: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  search: {
    height: 54,
    borderRadius: 18,
    borderWidth: 1.5,
    borderColor: C.line,
    backgroundColor: C.white,
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 16,
    paddingRight: 6,
    gap: 10,
  },
  searchInput: { flex: 1, fontSize: 16, color: C.ink, paddingVertical: 0 },
  clear: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center' },
  filter: { width: 42, height: 42, borderRadius: 13, backgroundColor: C.primary, alignItems: 'center', justifyContent: 'center' },
  results: { borderRadius: 18, backgroundColor: C.white, borderWidth: 1, borderColor: C.line, overflow: 'hidden' },
  resultRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 13 },
  trip: { borderRadius: 24, padding: 18, gap: 12, overflow: 'hidden' },
  tripCircle: { position: 'absolute', width: 200, height: 200, borderRadius: 100, right: -70, top: -90, backgroundColor: 'rgba(255,255,255,0.12)' },
  tripWhen: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 10, backgroundColor: 'rgba(255,255,255,0.2)' },
  tripBadge: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 10, backgroundColor: C.white },
  flame: { width: 30, height: 30, borderRadius: 10, backgroundColor: '#FFEDD5', alignItems: 'center', justifyContent: 'center' },
  pill: { height: 40, paddingHorizontal: 16, borderRadius: 20, backgroundColor: C.white, borderWidth: 1, borderColor: C.line, justifyContent: 'center' },
  pillSmall: { height: 34, paddingHorizontal: 14, borderRadius: 17, backgroundColor: C.white, borderWidth: 1, borderColor: C.line, justifyContent: 'center' },
  pillOn: { backgroundColor: C.primary, borderColor: C.primary },
  trend: { width: CARD_W, height: 290, borderRadius: 26, overflow: 'hidden' },
  trendCircle: { position: 'absolute', width: 220, height: 220, borderRadius: 110, right: -90, top: -80, backgroundColor: 'rgba(255,255,255,0.16)' },
  trendShade: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 150 },
  rank: {
    position: 'absolute',
    top: 14,
    left: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 11,
    backgroundColor: 'rgba(234,88,12,0.92)',
  },
  trendText: { position: 'absolute', left: 16, right: 16, bottom: 16, gap: 6 },
  fitPill: { alignSelf: 'flex-start', marginTop: 4, paddingHorizontal: 9, paddingVertical: 5, borderRadius: 10, backgroundColor: C.amberSoft },
  skeleton: { backgroundColor: C.sky, opacity: 0.6 },
  quick: { flexDirection: 'row', gap: 10, paddingHorizontal: 24 },
  quickTile: { width: 60, height: 60, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  dayChip: { height: 44, paddingHorizontal: 14, borderRadius: 14, backgroundColor: C.white, borderWidth: 1, borderColor: C.line, alignItems: 'center', justifyContent: 'center' },
  dayChipOn: { backgroundColor: C.ink, borderColor: C.ink },
  planCard: { marginHorizontal: 24, paddingHorizontal: 16, paddingTop: 6, borderRadius: 22, backgroundColor: C.white, borderWidth: 1, borderColor: C.line },
  planRow: { flexDirection: 'row', gap: 14, paddingVertical: 12 },
  planLine: { borderBottomWidth: 1, borderBottomColor: '#F1F5F9' },
  addRow: { minHeight: 44, justifyContent: 'center', borderTopWidth: 1, borderTopColor: '#F1F5F9' },
  placeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 10,
    paddingLeft: 10,
    paddingRight: 12,
    borderRadius: 18,
    backgroundColor: C.white,
    borderWidth: 1,
    borderColor: C.line,
  },
  placeTile: { width: 48, height: 48, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  badge: { paddingHorizontal: 9, paddingVertical: 5, borderRadius: 10 },
  emptyRow: { padding: 16, borderRadius: 18, backgroundColor: C.white, borderWidth: 1, borderColor: C.line },
});

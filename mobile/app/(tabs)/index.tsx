import { Ionicons } from '@expo/vector-icons';
import * as Location from 'expo-location';
import { LinearGradient } from '../../src/Gradient';
import { LinearGradient as RealGradient } from 'expo-linear-gradient';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Image, Linking, RefreshControl, ScrollView, StyleSheet, TextInput, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AlertBanner } from '../../src/ComingSoon';
import { api, errorMessage, mediaUrl } from '../../src/api';
import { useAuth } from '../../src/auth';
import { addDays, dayName, hhmm, isoDate, money, parseDate, shortDate } from '../../src/format';
import { SectionHead, dateRange, daysUntil, haversine, shadowCard, shadowSoft, soonLabel } from '../../src/kit';
import { checklist, nextTrip, todayIndex, useTrips } from '../../src/trips';
import type { Booking, BusinessKind, CancelPolicy, DestinationCard, Interest, PlanItem, SavedItem, Trip, TripDetail } from '../../src/types';
import { C, FadeIn, haptic, type IconName, Nudge, PressableScale, Skeleton, smooth, T, useToast } from '../../src/ui';
import { useAsync } from '../../src/useAsync';
import { type DayWeather, forecast, tempsNow } from '../../src/weather';

// ---------- small helpers ----------

function greeting(): string {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
}

const CARD_W = 236;
// The trending card colours from the Home board, when a place has no photo yet.
const TREND_GRADS: [string, string, string][] = [
  ['#7DD3FC', '#0EA5E9', '#1D4ED8'],
  ['#99F6E4', '#14B8A6', '#0F766E'],
  ['#FBCFE8', '#F472B6', '#9D174D'],
  ['#FDE68A', '#F59E0B', '#B45309'],
];
const CARD_GAP = 14;
const LIVE = (b: Booking) => !['cancelled', 'refunded', 'expired'].includes(b.status);
const PAID = (b: Booking) => ['held', 'checked_in', 'completed'].includes(b.status);

/** How many trending destinations Home shows. Explore has them all. */
const TRENDING_ON_HOME = 8;

const TREND_CHIPS: { key: 'trend' | 'you' | 'top' | Interest; label: string }[] = [
  { key: 'you', label: 'For you' },
  { key: 'top', label: 'Top rated' },
  { key: 'beach', label: 'Beaches' },
  { key: 'nature', label: 'Nature' },
  { key: 'culture', label: 'Culture' },
  { key: 'spa', label: 'Spa' },
];

function Pill({ label, on, onPress, small }: { label: string; on: boolean; onPress: () => void; small?: boolean }) {
  return (
    <PressableScale
      onPress={onPress}
      haptic="select"
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      style={[small ? styles.pillSmall : styles.pill, on ? (small ? styles.pillDark : styles.pillOn) : null]}
    >
      <T size={small ? 13 : 14} weight={small && !on ? '600' : '700'} color={on ? C.white : C.ink}>
        {label}
      </T>
    </PressableScale>
  );
}

function Check({ on }: { on: boolean }) {
  const v = useRef(new Animated.Value(on ? 1 : 0)).current;
  useEffect(() => {
    Animated.spring(v, { toValue: on ? 1 : 0, useNativeDriver: true, speed: 22, bounciness: 10 }).start();
  }, [on, v]);
  return (
    <View style={[styles.box, on ? styles.boxOn : null]}>
      <Animated.View style={{ transform: [{ scale: v }], opacity: v }}>
        <Ionicons name="checkmark" size={14} color={C.white} />
      </Animated.View>
    </View>
  );
}

// ---------- the top card ----------

/** Can this stay still be cancelled for free? */
function freeCancel(policy: CancelPolicy | undefined, checkIn: string): boolean {
  const days = policy === 'free_3_days' ? 3 : policy === 'free_7_days' ? 7 : null;
  return days != null && daysUntil(checkIn) >= days;
}

function TripCard({ trip, policy }: { trip: TripDetail; policy?: CancelPolicy }) {
  const stay = trip.bookings.find(LIVE);
  const paid = trip.bookings.some(PAID);
  const days = trip.start_date ? daysUntil(trip.start_date) : null;
  const when = days == null ? 'NO DATES YET' : days === 0 ? 'TODAY' : days === 1 ? 'TOMORROW' : `IN ${days} DAYS`;
  return (
    <YellowCard
      label={`YOUR NEXT TRIP · ${when}`}
      title={stay?.business_name ?? trip.destination.name}
      sub={[trip.destination.name, trip.start_date && trip.end_date ? dateRange(trip.start_date, trip.end_date) : `${trip.day_count} days`].join(' · ')}
      status={!stay ? 'No stay booked yet' : paid ? (freeCancel(policy, stay.check_in) ? 'Paid · free cancellation' : 'Paid · room held for you') : 'Waiting for payment'}
      ok={paid}
      onView={() => router.navigate('/profile')}
      onMap={() => router.navigate({ pathname: '/map', params: { dest: trip.destination.slug } })}
    />
  );
}

/** The yellow "next trip" card from the Home board. */
function YellowCard({ label, title, sub, status, ok, onView, onMap }: { label: string; title: string; sub: string; status: string; ok: boolean; onView: () => void; onMap: () => void }) {
  return (
    <View style={[styles.yellow, { marginHorizontal: 24 }]} accessibilityLabel={`${label}. ${title}, ${sub}. ${status}`}>
      <T size={12} weight="700" color="#7A4B00" style={{ letterSpacing: 1.4 }}>
        {label}
      </T>
      <View style={{ gap: 2 }}>
        <T size={15} weight="700" color="#0B1B3A">
          {title}
        </T>
        <T size={13} color="#33415C">
          {sub}
        </T>
      </View>
      <View style={{ height: 1, backgroundColor: '#FFD966' }} />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <View style={[styles.yDot, !ok && { backgroundColor: '#7A4B00' }]}>
          <Ionicons name={ok ? 'checkmark' : 'time-outline'} size={13} color="#FFFFFF" />
        </View>
        <T size={15} weight="700" color="#0B1B3A">
          {status}
        </T>
      </View>
      <View style={{ flexDirection: 'row', gap: 10, marginTop: 2 }}>
        <PressableScale onPress={onView} accessibilityRole="button" outerStyle={{ flex: 1 }} style={styles.yBtn}>
          <T size={14} weight="700" color="#FFFFFF">
            View
          </T>
        </PressableScale>
        <PressableScale onPress={onMap} accessibilityRole="button" outerStyle={{ flex: 1 }} style={styles.yGhost}>
          <T size={14} weight="700" color="#0B1B3A">
            Map
          </T>
        </PressableScale>
      </View>
    </View>
  );
}

/** The trip card for a stay you booked without making a trip. */
function BookingCard({ b, policy }: { b: Booking; policy?: CancelPolicy }) {
  const days = daysUntil(b.check_in);
  const when = b.status === 'checked_in' ? 'HAPPENING NOW' : days <= 0 ? 'TODAY' : days === 1 ? 'TOMORROW' : `IN ${days} DAYS`;
  const paid = PAID(b);
  return (
    <YellowCard
      label={`YOUR NEXT STAY · ${when}`}
      title={b.business_name}
      sub={`${dateRange(b.check_in, b.check_out)} · ${b.guests} ${b.guests === 1 ? 'guest' : 'guests'}`}
      status={paid ? (freeCancel(policy, b.check_in) ? 'Paid · free cancellation' : 'Paid · room held for you') : 'Waiting for payment'}
      ok={paid}
      onView={() => router.push(`/booking/${b.id}`)}
      onMap={() => router.navigate('/map')}
    />
  );
}

function PlanCta() {
  return (
    <View style={[styles.yellow, { marginHorizontal: 24 }]}>
      <T size={12} weight="700" color="#7A4B00" style={{ letterSpacing: 1.4 }}>
        NO TRIP YET
      </T>
      <View style={{ gap: 2 }}>
        <T size={15} weight="700" color="#0B1B3A">
          Plan your next trip
        </T>
        <T size={13} color="#33415C">
          Pick a place and dates. Romoa helps with the rest.
        </T>
      </View>
      <View style={{ height: 1, backgroundColor: '#FFD966' }} />
      <View style={{ flexDirection: 'row', gap: 10, marginTop: 2 }}>
        <PressableScale haptic="firm" onPress={() => router.push('/trip/new')} accessibilityRole="button" outerStyle={{ flex: 1 }} style={styles.yBtn}>
          <T size={14} weight="700" color="#FFFFFF">
            Plan a trip
          </T>
        </PressableScale>
        <PressableScale onPress={() => router.navigate('/explore')} accessibilityRole="button" outerStyle={{ flex: 1 }} style={styles.yGhost}>
          <T size={14} weight="700" color="#0B1B3A">
            Explore
          </T>
        </PressableScale>
      </View>
    </View>
  );
}

/** During the trip: what you're doing now and what's next. */
function TodayCard({ trip, day, weather }: { trip: TripDetail; day: number; weather?: DayWeather }) {
  const { run } = useTrips();
  const toast = useToast();
  const items = trip.items.filter((i) => i.day === day);
  const open = items.filter((i) => !i.done);
  const now = open[0];
  const next = open[1];
  const [busy, setBusy] = useState(false);

  const directions = () => {
    if (now?.lat != null && now.lng != null) {
      Linking.openURL(`https://www.google.com/maps/dir/?api=1&destination=${now.lat},${now.lng}`).catch(() => toast("Couldn't open maps.", 'error'));
    } else router.navigate({ pathname: '/map', params: { dest: trip.destination.slug } });
  };
  const markDone = async () => {
    if (!now) return;
    setBusy(true);
    try {
      await run((id) => api.updatePlanItem(id, now.id, { done: true }));
      haptic.success();
    } catch (e) {
      toast(errorMessage(e), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={{ marginHorizontal: 24 }}>
      <LinearGradient colors={['#0B1B3A', '#0B1B3A']} style={[styles.trip]}>
        <View style={[styles.tripCircle, { backgroundColor: 'rgba(255,255,255,0.08)' }]} />
        <View style={styles.between}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <View style={styles.liveDot} />
            <T size={12} weight="700" color="#BBF7D0" style={{ letterSpacing: 0.6 }}>
              TODAY · DAY {day + 1} OF {trip.day_count}
            </T>
          </View>
          <View style={styles.tripWhen}>
            <T size={12} weight="700" color={C.white}>
              {weather ? `${weather.high}° · ` : ''}
              {trip.destination.name}
            </T>
          </View>
        </View>
        {now ? (
          <>
            <View style={{ gap: 3 }}>
              <T size={12} weight="700" color="#93C5FD">
                NOW · {hhmm(now.at)}
              </T>
              <T size={21} weight="700" color={C.white} style={{ lineHeight: 26, letterSpacing: -0.4 }}>
                {now.title}
              </T>
              {now.note ? (
                <T size={13} color="#CBD5E1">
                  {now.note}
                </T>
              ) : null}
            </View>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <PressableScale outerStyle={{ flex: 1 }} onPress={directions} style={styles.todayBtn}>
                <Ionicons name="navigate" size={16} color={C.primary} />
                <T size={14} weight="700">
                  Directions
                </T>
              </PressableScale>
              <PressableScale outerStyle={{ flex: 1 }} haptic="firm" onPress={markDone} disabled={busy} style={styles.todayGhost}>
                <T size={14} weight="700" color={C.white}>
                  {busy ? '…' : 'Mark done'}
                </T>
              </PressableScale>
            </View>
            <View style={styles.nextRow}>
              <T size={12} weight="700" color="#93C5FD">
                NEXT
              </T>
              <T size={14} weight="600" color="#E2E8F0" style={{ flex: 1 }} lines={1}>
                {next ? `${hhmm(next.at)} · ${next.title}` : 'Nothing else planned today'}
              </T>
            </View>
          </>
        ) : (
          <View style={{ gap: 10 }}>
            <T size={20} weight="700" color={C.white}>
              {items.length ? 'All done for today' : 'A free day'}
            </T>
          </View>
        )}
      </LinearGradient>
    </View>
  );
}

/** One thing to do: its time, a tick box, what it is. */
function TaskRow({ at, title, note, on, gold, onPress }: { at: string; title: string; note?: string; on: boolean; gold?: boolean; onPress: () => void }) {
  return (
    <PressableScale
      haptic={false}
      scaleTo={0.99}
      onPress={onPress}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: on }}
      accessibilityLabel={`${at} ${title}`}
      style={[styles.nudgeRow, on && { opacity: 0.62 }]}
    >
      <T size={15} weight="800" color={gold ? '#B45309' : C.primary} style={{ width: 50 }}>
        {at}
      </T>
      <View style={styles.checkTile}>
        <Check on={on} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <T size={15} weight="700" style={{ textDecorationLine: on ? 'line-through' : 'none' }}>
          {title}
        </T>
        {note ? (
          <T size={12} color={C.faint}>
            {note}
          </T>
        ) : null}
      </View>
    </PressableScale>
  );
}

/** Before the trip: today's things to do, so you're ready to go. */
function BeforeYouGo({ trip }: { trip: TripDetail }) {
  const { user } = useAuth();
  const { run, apply } = useTrips();
  const toast = useToast();
  const all = checklist(trip, !!user?.needs.includes('kids'));
  // Five at a time. They stay on screen while you tick them; the rest come once all five are done.
  const first = all.slice(0, 5);
  const rest = all.slice(5);
  const shown = first.every((c) => c.on) && rest.some((c) => !c.on) ? rest : first;

  const tick = async (key: (typeof all)[number]['key'], on: boolean) => {
    if (key === 'paid') {
      const paidStay = on ? trip.bookings.find(PAID) : undefined;
      if (paidStay) router.push(`/booking/${paidStay.id}`);
      else router.navigate({ pathname: '/book', params: { dest: trip.destination.slug } });
      return;
    }
    haptic.select();
    const before = trip;
    const next = on ? trip.checks.filter((c) => c !== key) : [...trip.checks, key];
    apply({ ...trip, checks: next });
    try {
      await run((id) => api.updateTrip(id, { checks: next }));
    } catch (e) {
      apply(before);
      toast(errorMessage(e), 'error');
    }
  };

  return (
    <View style={{ gap: 10 }}>
      {shown.map((c, i) => (
        <FadeIn key={c.key} index={i}>
          <TaskRow at={c.at} title={c.title} note={c.hint} on={c.on} onPress={() => tick(c.key, c.on)} />
        </FadeIn>
      ))}
    </View>
  );
}

// ---------- trending, with ratings ----------

function TrendCard({ d, rank, x, index, temp }: { d: DestinationCard; temp?: number; rank: number; x: Animated.Value; index: number }) {
  const step = CARD_W + CARD_GAP;
  const scale = x.interpolate({
    inputRange: [(index - 1) * step, index * step, (index + 1) * step],
    outputRange: [0.96, 1, 0.96],
    extrapolate: 'clamp',
  });
  const soon = soonLabel(d);
  const fit = soon ?? (d.fit_count && d.fit_count > 0 ? `${d.fit_count} ${d.fit_count === 1 ? 'stay fits' : 'stays fit'} you` : `${d.stay_count} ${d.stay_count === 1 ? 'stay' : 'stays'}`);
  return (
    <Animated.View style={{ transform: [{ scale }] }}>
      <PressableScale
        onPress={() => router.push(`/destination/${d.slug}`)}
        scaleTo={0.98}
        accessibilityRole="button"
        accessibilityLabel={`${d.name}, ${d.country}. ${d.rating != null ? `Rated ${d.rating} out of 5. ` : ''}${fit}`}
        style={[styles.trend, shadowCard]}
      >
        <RealGradient colors={TREND_GRADS[(rank - 1) % TREND_GRADS.length]} locations={[0, 0.45, 1]} start={{ x: 0.3, y: 0 }} end={{ x: 0.7, y: 1 }} style={StyleSheet.absoluteFill} />
        {d.cover_url ? <Image source={{ uri: mediaUrl(d.cover_url) }} style={StyleSheet.absoluteFill} accessibilityIgnoresInvertColors /> : null}
        <View style={styles.trendCircle} />
        <LinearGradient colors={['rgba(15,23,42,0)', 'rgba(15,23,42,0.55)']} style={styles.trendShade} />
        <View style={styles.rank}>
          <Ionicons name={soon ? 'time-outline' : 'trending-up'} size={13} color={C.white} />
          <T size={12} weight="700" color={C.white}>
            {soon ? 'Soon' : `#${rank}`}
          </T>
        </View>
        {temp != null ? (
          <View style={styles.temp}>
            <T size={12} weight="700">
              {temp}°
            </T>
          </View>
        ) : null}
        <View style={styles.trendText}>
          <T size={24} weight="800" color={C.white} style={{ letterSpacing: -0.6, lineHeight: 28 }}>
            {d.name}
          </T>
          <T size={14} weight="500" color="rgba(255,255,255,0.92)">
            {d.country}
          </T>
          {d.rating != null ? (
            <View style={styles.ratingPill}>
              <Ionicons name="star" size={11} color="#FDE68A" />
              <T size={12} weight="700" color={C.white}>
                {d.rating.toFixed(1)} · {d.rating_count.toLocaleString('en-US')} {d.rating_count === 1 ? 'rating' : 'ratings'}
              </T>
            </View>
          ) : soon ? (
            <View style={styles.ratingPill}>
              <T size={12} weight="700" color={C.white}>
                {fit}
              </T>
            </View>
          ) : null}
        </View>
      </PressableScale>
    </Animated.View>
  );
}

function Trending({ places, interests }: { places: DestinationCard[]; interests: Interest[] }) {
  const [chip, setChip] = useState<'trend' | 'you' | 'top' | Interest>('you');
  const x = useRef(new Animated.Value(0)).current;
  const temps = useAsync(() => tempsNow(places), [places.map((p) => p.slug).join(',')]);
  // The server sends destinations in trending order; Home shows only the top ones.
  const list = useMemo(() => {
    let out: DestinationCard[];
    if (chip === 'trend') out = places;
    else if (chip === 'top') out = [...places].filter((d) => d.rating_count > 0).sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0) || b.rating_count - a.rating_count);
    else if (chip !== 'you') out = places.filter((d) => d.interests.includes(chip));
    else {
      const score = (d: DestinationCard) => d.interests.filter((i) => interests.includes(i)).length;
      out = interests.length ? [...places].sort((a, b) => score(b) - score(a) || places.indexOf(a) - places.indexOf(b)) : places;
    }
    return out.slice(0, TRENDING_ON_HOME);
  }, [chip, places, interests]);

  return (
    <View style={{ gap: 12 }}>
      <SectionHead title="Trending destinations" icon="flame" action="See all" onAction={() => router.navigate('/explore')} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: 24 }}>
        {TREND_CHIPS.map((c) => (
          <Pill
            key={c.key}
            label={c.label}
            on={chip === c.key}
            onPress={() => {
              x.setValue(0);
              setChip(c.key);
            }}
          />
        ))}
      </ScrollView>
      {list.length ? (
        <Animated.ScrollView
          key={chip}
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
              <TrendCard d={d} temp={temps.data?.[d.slug]} index={i} x={x} rank={chip === 'top' || chip === 'you' ? i + 1 : places.indexOf(d) + 1} />
            </FadeIn>
          ))}
          {places.length > list.length ? (
            <PressableScale onPress={() => router.navigate('/explore')} accessibilityRole="button" style={styles.seeAllCard}>
              <Ionicons name="compass-outline" size={28} color={C.primary} />
              <T size={15} weight="700" color={C.primary} style={{ textAlign: 'center' }}>
                See all {places.length}
              </T>
              <T size={12} color={C.muted} style={{ textAlign: 'center' }}>
                destinations in Explore
              </T>
            </PressableScale>
          ) : null}
        </Animated.ScrollView>
      ) : (
        <View style={[styles.emptyRow, { marginHorizontal: 24 }]}>
          <T color={C.muted}>{chip === 'top' ? 'No ratings yet. Travellers rate places after their trip.' : 'No destinations for this yet. More are coming.'}</T>
        </View>
      )}
    </View>
  );
}

// ---------- your plan, with checkboxes and weather ----------

function weatherLine(w: DayWeather, items: PlanItem[], day: number): { title: string; note: string; warn: boolean } {
  const outdoors = items.some((i) => i.kind === 'photo' || i.kind === 'todo' || /beach|swim|boat|dhow|sunset|park|walk/i.test(i.title));
  if (w.wet) {
    return {
      title: `${w.icon} ${w.label[0].toUpperCase()}${w.label.slice(1)} likely on Day ${day + 1} · ${w.rain}% chance`,
      note: outdoors ? 'Do outdoor plans early, or swap one for something indoors' : 'Take an umbrella',
      warn: true,
    };
  }
  return {
    title: `Day ${day + 1} · ${w.high}° ${w.label}`,
    note: w.high >= 25 ? 'Good for the beach' : w.high >= 15 ? 'Good for walking around' : 'Bring a warm layer',
    warn: false,
  };
}

/** The weather row under the days: "29°, sunny · Good for the beach · sunset 18:24". */
function WeatherLine({ w, where, head, note }: { w?: DayWeather; where?: string; head?: string; note: string }) {
  return (
    <View style={styles.wxLine}>
      <Ionicons name={w?.wet ? 'rainy-outline' : w && w.high >= 22 ? 'sunny-outline' : 'partly-sunny-outline'} size={22} color={w?.wet ? '#475569' : '#E0A400'} />
      <T size={14} color="#33415C" style={{ flex: 1 }}>
        <T size={14} weight="700" color="#0B1B3A">
          {w ? `${w.high}°, ${w.label}` : head}
        </T>
        {where ? ` in ${where}` : ''} · {note}
        {w?.sunset ? ` · sunset ${w.sunset}` : ''}
      </T>
    </View>
  );
}

function DayCell({ top, main, on, width, onPress }: { top: string; main: string; on: boolean; width: number; onPress: () => void }) {
  return (
    <PressableScale onPress={onPress} haptic="select" accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={`${top} ${main}`} style={[styles.dayCell, { width }, on ? styles.dayCellOn : null]}>
      <T size={12} weight="600" color={on ? C.primary : C.faint}>
        {top}
      </T>
      <T size={16} weight="700" color={on ? C.primary : C.ink} lines={1}>
        {main}
      </T>
    </PressableScale>
  );
}

/** With no trip yet: the next four days, and the first things to do in Romoa. Each one ticks itself when it is really done. */
function StartToday({ place, savedCount, tripCount, bookingCount }: { place: DestinationCard | null; savedCount: number; tripCount: number; bookingCount: number }) {
  const { user } = useAuth();
  const { width } = useWindowDimensions();
  const [day, setDay] = useState(0);
  const today = new Date();
  const from = isoDate(today);
  const weather = useAsync(() => (place ? forecast(place.lat, place.lng, from, 4) : Promise.resolve([])), [place?.slug, from]);
  const date = addDays(today, day);
  const w = weather.data?.find((x) => x.date === isoDate(date));
  const label = (d: Date) => shortDate(isoDate(d)).split(' ').slice(1).join(' ');
  const tasks: { at: string; title: string; note: string; on: boolean; go: () => void }[] = [
    { at: '08:30', title: 'Choose what matters to you', note: 'Food, kids, budget and more', on: !!(user?.needs.length || user?.interests.length), go: () => router.push('/needs') },
    { at: '11:15', title: 'Add an emergency contact for SOS', note: 'Takes a minute', on: !!user?.safety_contacts?.length, go: () => router.push('/safety') },
    { at: '12:00', title: 'Save a place you like', note: 'It stays here on Home', on: savedCount > 0, go: () => router.navigate('/explore') },
    { at: '17:30', title: 'Plan your next trip', note: 'Pick a place and dates', on: tripCount > 0, go: () => router.push('/trip/new') },
    { at: '19:30', title: 'Book your stay', note: 'Your money is held safely until you arrive', on: bookingCount > 0, go: () => router.navigate('/book') },
  ];
  return (
    <View style={{ gap: 10, paddingHorizontal: 24 }}>
      <T size={22} weight="800" style={{ letterSpacing: -0.4, marginTop: 4, marginBottom: 2 }}>
        The rest of today
      </T>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {[0, 1, 2, 3].map((i) => (
          <DayCell
            key={i}
            width={(width - 48 - 24) / 4}
            on={day === i}
            top={i === 0 ? 'Today' : dayName(addDays(today, i))}
            main={label(addDays(today, i))}
            onPress={() => {
              smooth(200);
              setDay(i);
            }}
          />
        ))}
      </View>
      {w && place ? <WeatherLine w={w} where={place.name} note={w.wet ? 'Take an umbrella' : w.high >= 25 ? 'Good for the beach' : w.high >= 15 ? 'Good for walking around' : 'Bring a warm layer'} /> : null}
      {day === 0 ? (
        tasks.map((t, i) => (
          <FadeIn key={t.at} index={i}>
            <TaskRow at={t.at} title={t.title} note={t.note} on={t.on} onPress={t.go} />
          </FadeIn>
        ))
      ) : (
        <>
          <T size={14} color={C.muted}>
            Nothing planned for {label(date)} yet.
          </T>
          <PressableScale onPress={() => router.push('/trip/new')} accessibilityRole="button" style={styles.addDay}>
            <T size={14} weight="700" color={C.primary}>
              + Plan a trip
            </T>
          </PressableScale>
        </>
      )}
    </View>
  );
}

function YourPlan({ trip, weather, startDay }: { trip: TripDetail; weather: DayWeather[]; startDay: number }) {
  const { run, apply } = useTrips();
  const toast = useToast();
  const { width } = useWindowDimensions();
  const [day, setDay] = useState(startDay);
  useEffect(() => setDay(startDay), [startDay, trip.id]);
  const items = trip.items.filter((i) => i.day === day).sort((a, b) => a.at.localeCompare(b.at));
  const done = items.filter((i) => i.done).length;
  const start = trip.start_date ? parseDate(trip.start_date) : null;
  const wxFor = (i: number) => (start ? weather.find((w) => w.date === isoDate(addDays(start, i))) : undefined);
  const w = wxFor(day);
  const line = w ? weatherLine(w, items, day) : null;
  // The forecast reaches 15 days ahead. Until then, say when it opens.
  const opensOn = start ? addDays(start, day - 15) : null;
  const opens = !w && opensOn && opensOn > new Date() ? shortDate(isoDate(opensOn)).split(' ').slice(1).join(' ') : null;
  const before = todayIndex(trip) == null && (!trip.start_date || daysUntil(trip.start_date) > 0);
  // Four days fit across; longer trips scroll.
  const cellW = (width - 48 - 24) / 4;

  const toggle = async (it: PlanItem) => {
    const on = !it.done;
    haptic.select();
    const before = trip;
    apply({ ...trip, items: trip.items.map((x) => (x.id === it.id ? { ...x, done: on } : x)) });
    if (on && items.length > 0 && done + 1 === items.length) haptic.success();
    try {
      await run((id) => api.updatePlanItem(id, it.id, { done: on }));
    } catch (e) {
      apply(before);
      toast(errorMessage(e), 'error');
    }
  };

  return (
    <View style={{ gap: 10 }}>
      <View style={{ paddingHorizontal: 24, marginTop: 4, marginBottom: 2 }}>
        <T size={22} weight="800" style={{ letterSpacing: -0.4 }}>
          The rest of today
        </T>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} scrollEnabled={trip.day_count > 4} contentContainerStyle={{ gap: 8, paddingHorizontal: 24 }}>
        {Array.from({ length: trip.day_count }, (_, i) => {
          const on = i === day;
          return (
            <DayCell
              key={i}
              width={cellW}
              on={on}
              top={start ? dayName(addDays(start, i)) : 'Trip'}
              main={`Day ${i + 1}`}
              onPress={() => {
                smooth(200);
                setDay(i);
              }}
            />
          );
        })}
      </ScrollView>
      <View style={{ paddingHorizontal: 24, gap: 10 }}>
        {line && w ? (
          <FadeIn key={`wx-${day}`}>
            <WeatherLine w={w} note={line.note} />
          </FadeIn>
        ) : opens ? (
          <WeatherLine head="Weather soon" note={`forecast opens on ${opens}`} />
        ) : !start ? (
          <WeatherLine head="Pick your dates" note="then see the weather here" />
        ) : null}
        {before && day === 0 ? (
          <BeforeYouGo trip={trip} />
        ) : items.length ? (
          items.map((it, i) => (
            <FadeIn key={it.id} index={i}>
              <TaskRow at={hhmm(it.at)} title={it.title} note={it.note} on={it.done} gold={it.kind === 'photo'} onPress={() => toggle(it)} />
            </FadeIn>
          ))
        ) : (
          <>
            <T size={14} color={C.muted}>
              Nothing planned for Day {day + 1} yet.
            </T>
            <PressableScale onPress={() => router.navigate('/profile')} accessibilityRole="button" style={styles.addDay}>
              <T size={14} weight="700" color={C.primary}>
                + Add to Day {day + 1}
              </T>
            </PressableScale>
          </>
        )}
      </View>
    </View>
  );
}

/** A trip that's over and not saved to Memories yet. */
function SaveTripCard({ trip }: { trip: Trip }) {
  return (
    <PressableScale
      haptic="firm"
      onPress={() => router.push({ pathname: '/memory/[trip]', params: { trip: trip.id } })}
      accessibilityRole="button"
      style={[styles.memoryBanner, { marginHorizontal: 24 }]}
    >
      <View style={styles.memoryIcon}>
        <Ionicons name="images-outline" size={20} color="#7A4B00" />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <T size={15} weight="700" color="#4A2E00">
          Save your trip to {trip.destination.name}
        </T>
        <T size={13} color="#7A4B00">
          Add photos and a few words for each day, then keep it in Memories.
        </T>
      </View>
      <Ionicons name="chevron-forward" size={18} color="#7A4B00" />
    </PressableScale>
  );
}

// ---------- rate a place you've been ----------

const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const STAR_WORDS = ['Poor', 'Okay', 'Good', 'Great', 'Amazing'];

function RateCard({ d, month }: { d: DestinationCard; month: string | null }) {
  const toast = useToast();
  const [mine, setMine] = useState<number | null>(d.my_rating);
  const [result, setResult] = useState<{ rating: number | null; count: number } | null>(null);
  const rate = async (n: number) => {
    haptic.firm();
    setMine(n);
    try {
      const r = await api.rate(d.slug, n);
      smooth();
      setResult({ rating: r.rating, count: r.rating_count });
    } catch (e) {
      setMine(d.my_rating);
      toast(errorMessage(e), 'error');
    }
  };
  return (
    <View style={[styles.card, { marginHorizontal: 24 }]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <RealGradient colors={['#99F6E4', '#14B8A6', '#0F766E']} locations={[0, 0.45, 1]} start={{ x: 0.3, y: 0 }} end={{ x: 0.7, y: 1 }} style={styles.rateArt} />
        <View style={{ flex: 1 }}>
          <T size={15} weight="700">
            {month ? `How was ${d.name}?` : `Been to ${d.name}?`}
          </T>
          <T size={13} color={C.muted}>
            {month ? `You were there in ${month}. Your rating helps rank the best places.` : 'If you have, rate it. Your rating helps rank the best places.'}
          </T>
        </View>
      </View>
      <View style={{ flexDirection: 'row', gap: 6 }} accessibilityRole="radiogroup" accessibilityLabel={`Rate ${d.name}`}>
        {[1, 2, 3, 4, 5].map((n) => {
          const on = (mine ?? 0) >= n;
          return (
            <PressableScale
              key={n}
              outerStyle={{ flex: 1 }}
              haptic={false}
              onPress={() => rate(n)}
              accessibilityRole="radio"
              accessibilityState={{ checked: mine === n }}
              accessibilityLabel={`${n} ${n === 1 ? 'star' : 'stars'}, ${STAR_WORDS[n - 1]}`}
              style={[styles.star, on ? styles.starOn : null]}
            >
              <Ionicons name="star" size={20} color={on ? '#F59E0B' : '#CBD5E1'} />
            </PressableScale>
          );
        })}
      </View>
      <T size={13} weight="600" color={result ? C.green : C.faint}>
        {result && mine
          ? `Thanks! You rated ${d.name} ${STAR_WORDS[mine - 1].toLowerCase()}. It now has ${result.rating?.toFixed(1)} from ${result.count} ratings.`
          : 'Tap a star. You can change it any time.'}
      </T>
    </View>
  );
}

// ---------- saved ----------

function SavedRow({ items }: { items: SavedItem[] }) {
  if (!items.length) return null;
  const go = (s: SavedItem) =>
    s.kind === 'destination' ? router.push(`/destination/${s.id}`) : s.kind === 'stay' ? router.push(`/stay/${s.id}`) : router.push(`/service/${s.id}`);
  const label = { destination: 'Place', stay: 'Stay', service: 'Service' } as const;
  const tint = ['#DBEAFE', '#FCE7F3', '#FEF3C7', '#CCFBF1'];
  const price = (s: SavedItem) =>
    s.from_price_cents == null || s.kind === 'destination' ? s.sub : s.kind === 'stay' ? `${money(s.from_price_cents, s.currency ?? 'USD')} / night` : `from ${money(s.from_price_cents, s.currency ?? 'USD')}`;
  return (
    <View style={{ gap: 12 }}>
      <SectionHead title="Saved" action="See all" onAction={() => router.navigate('/profile')} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingHorizontal: 24, paddingBottom: 4 }}>
        {items.map((s, i) => (
          <FadeIn key={`${s.kind}-${s.id}`} index={i}>
            <PressableScale onPress={() => go(s)} scaleTo={0.97} style={styles.saved}>
              <View style={[styles.savedArt, { backgroundColor: tint[i % tint.length] }]}>
                {s.photo_url ? <Image source={{ uri: mediaUrl(s.photo_url) }} style={StyleSheet.absoluteFill} accessibilityIgnoresInvertColors /> : null}
              </View>
              <View style={{ paddingHorizontal: 4, gap: 2 }}>
                <T size={11} weight="700" color={C.primary} style={{ letterSpacing: 1 }}>
                  {label[s.kind].toUpperCase()}
                </T>
                <T size={15} weight="700" lines={1}>
                  {s.name}
                </T>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
                  {s.rating != null ? <Ionicons name="star" size={10} color={C.faint} /> : null}
                  <T size={12} color={C.faint} lines={1} style={{ flexShrink: 1 }}>
                    {[s.rating != null ? s.rating.toFixed(1) : null, price(s)].filter(Boolean).join(' · ')}
                  </T>
                </View>
              </View>
            </PressableScale>
          </FadeIn>
        ))}
      </ScrollView>
    </View>
  );
}

/** Nothing saved yet: popular places to save with one tap. */
function SaveIdeas({ places, onSaved }: { places: DestinationCard[]; onSaved: () => void }) {
  const toast = useToast();
  const [busy, setBusy] = useState<string | null>(null);
  const tint = ['#DBEAFE', '#FCE7F3', '#FEF3C7', '#CCFBF1'];
  if (!places.length) return null;
  const save = async (d: DestinationCard) => {
    if (busy) return;
    setBusy(d.slug);
    haptic.select();
    try {
      await api.saveDestination(d.slug, true);
      smooth();
      onSaved();
    } catch (e) {
      toast(errorMessage(e), 'error');
    } finally {
      setBusy(null);
    }
  };
  return (
    <View style={{ gap: 12 }}>
      <SectionHead title="Saved" sub="Tap a bookmark to keep a place here" action="See all" onAction={() => router.navigate('/explore')} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingHorizontal: 24, paddingBottom: 4 }}>
        {places.slice(0, 4).map((d, i) => (
          <View key={d.slug}>
            <PressableScale onPress={() => router.push(`/destination/${d.slug}`)} scaleTo={0.97} accessibilityRole="button" accessibilityLabel={d.name} style={styles.saved}>
              <View style={[styles.savedArt, { backgroundColor: tint[i % tint.length] }]}>
                {d.cover_url ? <Image source={{ uri: mediaUrl(d.cover_url) }} style={StyleSheet.absoluteFill} accessibilityIgnoresInvertColors /> : null}
              </View>
              <View style={{ paddingHorizontal: 4, gap: 2 }}>
                <T size={11} weight="700" color={C.primary} style={{ letterSpacing: 1 }}>
                  PLACE
                </T>
                <T size={15} weight="700" lines={1}>
                  {d.name}
                </T>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
                  {d.rating != null ? <Ionicons name="star" size={10} color={C.faint} /> : null}
                  <T size={12} color={C.faint} lines={1} style={{ flexShrink: 1 }}>
                    {[d.rating != null ? d.rating.toFixed(1) : null, d.country].filter(Boolean).join(' · ')}
                  </T>
                </View>
              </View>
            </PressableScale>
            <PressableScale outerStyle={styles.saveMark} onPress={() => save(d)} disabled={busy === d.slug} accessibilityRole="button" accessibilityLabel={`Save ${d.name}`} style={styles.saveMarkBtn}>
              <Ionicons name="bookmark-outline" size={16} color={C.primary} />
            </PressableScale>
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

// ---------- around your stay / near you ----------

type Kind = 'all' | 'stays' | 'photo' | 'services';
type AroundRow = { key: string; kind: Exclude<Kind, 'all'>; name: string; sub: string; icon?: IconName; badge: string; km: number | null; go: () => void };
const SERVICE_ICON: Partial<Record<BusinessKind, IconName>> = {
  spa: 'flower-outline',
  beauty: 'cut-outline',
  photographer: 'camera-outline',
  guide: 'walk-outline',
  driver: 'car-outline',
  chef: 'restaurant-outline',
};
const EMPTY: Record<Kind, string> = {
  all: 'Nothing available here yet',
  stays: 'No other stays available here yet',
  photo: 'No photo spots available here yet',
  services: 'No services available here yet',
};

function Around({
  title,
  sub,
  slug,
  near,
  skipId,
  where,
}: {
  title: string;
  sub: string;
  slug: string;
  near?: { lat: number; lng: number } | null;
  skipId?: string | null;
  where: string;
}) {
  const [kind, setKind] = useState<Kind>('all');
  const data = useAsync(() => api.map(slug, near), [slug, near?.lat, near?.lng]);
  const walk = (k: number | null) => (k == null ? '' : k < 1.5 ? `${Math.max(1, Math.round(k * 12))} min walk` : far(k));
  const far = (k: number | null) => (k == null ? '' : `${k < 0.1 ? 0.1 : k >= 5 ? Math.round(k) : Number(k.toFixed(1))} km`);

  const rows: AroundRow[] = [];
  for (const p of data.data?.places ?? []) {
    if (p.kind !== 'photo') continue;
    rows.push({ key: `p${p.id}`, kind: 'photo', name: p.name, sub: ['Photo spot', walk(p.distance_km)].filter(Boolean).join(' · '), badge: p.best_time || 'Photo', km: p.distance_km, go: () => router.navigate({ pathname: '/map', params: { dest: slug, focus: `place:${p.id}` } }) });
  }
  for (const v of data.data?.services ?? []) {
    rows.push({ key: `v${v.id}`, kind: 'services', name: v.name, icon: SERVICE_ICON[v.kind] ?? 'sparkles-outline', sub: ['Service', far(v.distance_km), v.tagline.toLowerCase()].filter(Boolean).join(' · '), badge: 'Book', km: v.distance_km, go: () => router.push(`/service/${v.id}`) });
  }
  for (const st of data.data?.stays ?? []) {
    if (st.id === skipId) continue;
    rows.push({ key: `s${st.id}`, kind: 'stays', name: st.name, sub: ['Stay', far(st.distance_km), st.needs_supported.slice(0, 2).join(', ')].filter(Boolean).join(' · '), badge: st.fit != null ? `${st.fit} fit` : money(st.from_price_cents, st.currency), km: st.distance_km, go: () => router.push(`/stay/${st.id}`) });
  }
  const within = near ? rows.filter((r) => r.km == null || r.km <= 25) : rows;
  const shown = within.filter((r) => kind === 'all' || r.kind === kind).sort((a, b) => (a.km ?? 999) - (b.km ?? 999)).slice(0, 4);
  const tile = { stays: ['#EEF4FF', C.primary, 'bed-outline'], photo: ['#EEF4FF', C.primary, 'camera-outline'], services: ['#EEF4FF', C.primary, 'sparkles-outline'] } as const;

  return (
    <View style={{ gap: 12 }}>
      <SectionHead title={title} sub={sub} action="See on map" onAction={() => router.navigate({ pathname: '/map', params: { dest: slug } })} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: 24 }}>
        {(['all', 'stays', 'photo', 'services'] as Kind[]).map((k) => (
          <Pill
            key={k}
            small
            label={{ all: 'All', stays: 'Stays', photo: 'Photo spots', services: 'Services' }[k]}
            on={kind === k}
            onPress={() => {
              smooth(200);
              setKind(k);
            }}
          />
        ))}
      </ScrollView>
      <View style={{ gap: 8, paddingHorizontal: 24 }}>
        {data.loading ? (
          <Skeleton style={{ height: 70, borderRadius: 18 }} />
        ) : shown.length ? (
          shown.map((r, i) => (
            <FadeIn key={r.key} index={i}>
              <PressableScale onPress={r.go} accessibilityRole="button" style={styles.placeRow}>
                <View style={[styles.placeTile, { backgroundColor: tile[r.kind][0] }]}>
                  <Ionicons name={r.icon ?? tile[r.kind][2]} size={22} color={tile[r.kind][1]} />
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <T size={15} weight="700" lines={1}>
                    {r.name}
                  </T>
                  <T size={13} color={C.faint} lines={2}>
                    {r.sub}
                  </T>
                </View>
                {r.kind === 'services' ? (
                  <View style={styles.bookBtn}>
                    <T size={13} weight="700" color="#1D4ED8">
                      Book
                    </T>
                  </View>
                ) : r.kind === 'photo' && r.badge !== 'Photo' ? (
                  <T size={12} weight="600" color={C.faint}>
                    Golden hour {r.badge}
                  </T>
                ) : null}
              </PressableScale>
            </FadeIn>
          ))
        ) : (
          <NothingNear text={EMPTY[kind].replace('here', where)} />
        )}
      </View>
    </View>
  );
}

function NothingNear({ text, action }: { text: string; action?: boolean }) {
  return (
    <FadeIn style={styles.nothing}>
      <View style={styles.nothingIcon}>
        <Ionicons name="location-outline" size={22} color={C.faint} />
      </View>
      <T size={15} weight="700" style={{ textAlign: 'center' }}>
        {text}
      </T>
      {action ? (
        <>
          <T size={13} color={C.muted} style={{ textAlign: 'center', lineHeight: 19 }}>
            Romoa has no stays, services or photo spots close to where you are right now. Explore a destination to see what’s there.
          </T>
          <PressableScale onPress={() => router.navigate('/explore')} style={styles.solidBtn}>
            <T size={14} weight="700" color={C.white}>
              Explore destinations
            </T>
          </PressableScale>
        </>
      ) : null}
    </FadeIn>
  );
}

/** With no trip: what's around where you are now (if Romoa has a destination close by). */
function NearYou({ places }: { places: DestinationCard[] }) {
  const [state, setState] = useState<'checking' | 'ask' | 'ready'>('checking');
  const [me, setMe] = useState<{ lat: number; lng: number } | null>(null);

  const locate = useCallback(async (ask: boolean) => {
    try {
      const perm = ask ? await Location.requestForegroundPermissionsAsync() : await Location.getForegroundPermissionsAsync();
      if (perm.status !== 'granted') {
        setState('ask');
        return;
      }
      const pos = await Location.getLastKnownPositionAsync() ?? (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }));
      if (pos) setMe({ lat: pos.coords.latitude, lng: pos.coords.longitude });
      setState('ready');
    } catch {
      setState('ready');
    }
  }, []);
  useEffect(() => {
    locate(false);
  }, [locate]);

  const closest = me
    ? places.map((d) => ({ d, km: haversine(me, d) })).sort((a, b) => a.km - b.km)[0]
    : undefined;
  const close = closest && closest.km <= 60 ? closest.d : null;

  if (state === 'checking') return null;
  if (state === 'ready' && close && me) {
    return <Around title="Near you" sub="Around where you are now · closest first" slug={close.slug} near={me} where="near you" />;
  }
  // Nothing of ours near you (or no location): show a popular place, and say so.
  const popular = places.find((d) => d.status !== 'soon' && d.stay_count > 0);
  if (popular) {
    return (
      <View style={{ gap: 8 }}>
        <Around title={`Around ${popular.name}`} sub={state === 'ask' ? 'A popular place to start' : 'Nothing near you yet, so here is a popular place'} slug={popular.slug} near={{ lat: popular.lat, lng: popular.lng }} where={`in ${popular.name}`} />
        {state === 'ask' ? (
          <PressableScale onPress={() => locate(true)} accessibilityRole="button" style={[styles.addDay, { marginHorizontal: 24 }]}>
            <T size={14} weight="700" color={C.primary}>
              Show what’s near me
            </T>
          </PressableScale>
        ) : null}
      </View>
    );
  }
  return (
    <View style={{ gap: 12 }}>
      <SectionHead title="Near you" sub="Around where you are now" />
      <View style={{ paddingHorizontal: 24 }}>
        {state === 'ask' ? (
          <View style={styles.nothing}>
            <View style={styles.nothingIcon}>
              <Ionicons name="navigate-outline" size={22} color={C.primary} />
            </View>
            <T size={15} weight="700">
              See what’s around you
            </T>
            <T size={13} color={C.muted} style={{ textAlign: 'center' }}>
              Turn on location to see stays, services and photo spots near you.
            </T>
            <PressableScale onPress={() => locate(true)} style={styles.solidBtn}>
              <T size={14} weight="700" color={C.white}>
                Turn on location
              </T>
            </PressableScale>
          </View>
        ) : (
          <NothingNear text="Nothing available near you yet" action />
        )}
      </View>
    </View>
  );
}

// ---------- the screen ----------

export default function Home() {
  const { user } = useAuth();
  const { current, trips: tripList, refresh: refreshTrips, choose, ready: tripsReady, loadingCurrent } = useTrips();
  const insets = useSafeAreaInsets();
  const [query, setQuery] = useState('');
  const places = useAsync(() => api.destinations(), [user?.id, user?.needs.join(',')]);
  const bookings = useAsync(() => api.bookings(), [user?.id]);
  const saved = useAsync(() => api.saved(), [user?.id]);

  // The trip on Home: the one open in the planner, if it hasn't ended.
  const trip = current && (!current.end_date || daysUntil(current.end_date) >= 0) ? current : null;
  // If the open trip is over, Home moves on to your next one.
  const upNext = current && !trip ? (nextTrip(tripList)?.id ?? null) : null;
  useFocusEffect(
    useCallback(() => {
      if (upNext) choose(upNext);
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [upNext]),
  );
  // Still finding out if you have a trip: hold its place, so the page doesn't jump.
  const finding = !tripsReady || (loadingCurrent && !current);
  const live = trip ? todayIndex(trip) : null;
  const stay = trip?.bookings.find(LIVE) ?? null;
  const stayInfo = useAsync(() => (stay ? api.stay(stay.business_id) : Promise.resolve(null)), [stay?.business_id]);
  const weather = useAsync(
    () => (trip?.start_date ? forecast(trip.destination.lat, trip.destination.lng, trip.start_date, trip.day_count) : Promise.resolve([])),
    [trip?.id, trip?.start_date, trip?.day_count],
  );

  // A booking with no trip around it still gets its card.
  const booking = useMemo(
    () =>
      trip
        ? undefined
        : (bookings.data ?? [])
            .filter((b) => ['held', 'checked_in', 'pending_payment'].includes(b.status) && daysUntil(b.check_out) >= 0)
            .sort((a, b) => a.check_in.localeCompare(b.check_in))[0],
    [bookings.data, trip],
  );
  const bookingStay = useAsync(() => (booking ? api.stay(booking.business_id) : Promise.resolve(null)), [booking?.business_id]);

  // A trip you've finished and haven't rated yet.
  const toRate = useMemo(() => {
    const past = tripList.filter((t) => t.end_date && daysUntil(t.end_date) < 0).sort((a, b) => (b.end_date ?? '').localeCompare(a.end_date ?? ''));
    for (const t of past) {
      const d = places.data?.find((p) => p.slug === t.destination.slug);
      if (d && d.my_rating == null) return { d, month: MONTH_NAMES[parseDate(t.start_date ?? t.end_date ?? '').getMonth()] ?? 'your trip' };
    }
    // No finished trip to ask about: ask about a popular place instead.
    const other = places.data?.find((p) => p.my_rating == null && p.status !== 'soon' && p.slug !== trip?.destination.slug);
    return other ? { d: other, month: null } : null;
  }, [tripList, places.data, trip?.destination.slug]);

  // The latest trip that's over (in the last 60 days) and not saved to Memories yet.
  const toSave = useMemo(
    () =>
      tripList
        .filter((t) => t.end_date && daysUntil(t.end_date) < 0 && daysUntil(t.end_date) >= -60 && !t.memory_saved_at)
        .sort((a, b) => (b.end_date ?? '').localeCompare(a.end_date ?? ''))[0] ?? null,
    [tripList],
  );

  const notes = useAsync(() => api.notifications().catch(() => []), []);
  const alerts = useAsync(() => api.myAlerts().catch(() => []), [user?.id]);
  const unread = (notes.data ?? []).filter((n) => n.unread).length;
  const convos = useAsync(() => api.conversations().catch(() => []), []);
  // Unread guest-place chats, plus messages from Romoa not opened yet (they're in the notifications too).
  const newMessages = (convos.data ?? []).reduce((n, c) => n + c.unread, 0) + (notes.data ?? []).filter((n) => n.unread && n.kind === 'romoa').length;

  // Refresh when coming back to Home (the first visit already loads).
  const firstFocus = useRef(true);
  useFocusEffect(
    useCallback(() => {
      if (firstFocus.current) {
        firstFocus.current = false;
        return;
      }
      bookings.reload(true);
      saved.reload(true);
      notes.reload(true);
      convos.reload(true);
      alerts.reload(true);
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []),
  );
  // While Home is open, check every 20 seconds for replies and news, so the bell and chat badges update by themselves.
  useFocusEffect(
    useCallback(() => {
      const t = setInterval(() => {
        notes.reload(true);
        convos.reload(true);
      }, 20_000);
      return () => clearInterval(t);
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []),
  );

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return (places.data ?? []).filter((d) => `${d.name} ${d.country} ${d.city}`.toLowerCase().includes(q)).slice(0, 5);
  }, [query, places.data]);

  const firstName = user?.full_name.split(' ')[0] ?? '';
  const refreshing = places.refreshing || bookings.refreshing;
  const near = stayInfo.data?.lat != null && stayInfo.data.lng != null ? { lat: stayInfo.data.lat, lng: stayInfo.data.lng } : null;
  const todayWeather = live != null ? (weather.data ?? []).find((w) => w.date === isoDate(new Date())) : undefined;

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: C.page }}
      contentContainerStyle={{ paddingTop: insets.top + 12, paddingBottom: insets.bottom + 130, gap: 22 }}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          tintColor={C.primary}
          onRefresh={() => {
            places.reload(true);
            bookings.reload(true);
            saved.reload(true);
            weather.reload(true);
            refreshTrips();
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
          {/* With no trip and no chats yet, there is nothing to open. */}
          {trip || booking || convos.data?.length || newMessages ? <PressableScale
            onPress={() => router.push('/messages')}
            accessibilityRole="button"
            accessibilityLabel={newMessages ? `Messages, ${newMessages} new` : 'Messages'}
            style={styles.bell}
          >
            <Nudge count={newMessages}>
              <Ionicons name="chatbubble-outline" size={20} color={C.ink} />
            </Nudge>
            {newMessages ? (
              <View style={[styles.bellBadge, { backgroundColor: C.primary }]}>
                <T size={10} weight="700" color={C.white} style={{ lineHeight: 13 }}>
                  {newMessages > 9 ? '9+' : newMessages}
                </T>
              </View>
            ) : null}
          </PressableScale> : null}
          <PressableScale
            onPress={() => router.push('/notifications')}
            accessibilityRole="button"
            accessibilityLabel={unread ? `Notifications, ${unread} new` : 'Notifications'}
            style={styles.bell}
          >
            <Nudge count={unread}>
              <Ionicons name="notifications-outline" size={20} color={C.ink} />
            </Nudge>
            {unread ? (
              <View style={styles.bellBadge}>
                <T size={10} weight="700" color={C.white} style={{ lineHeight: 13 }}>
                  {unread > 9 ? '9+' : unread}
                </T>
              </View>
            ) : null}
          </PressableScale>
          <PressableScale onPress={() => router.navigate('/profile')} accessibilityRole="button" accessibilityLabel="Your profile">
            <RealGradient colors={['#1D4ED8', '#38BDF8']} start={{ x: 0.2, y: 0 }} end={{ x: 0.8, y: 1 }} style={styles.avatar}>
              <T size={17} weight="700" color={C.white}>
                {firstName.slice(0, 1).toUpperCase() || 'R'}
              </T>
            </RealGradient>
          </PressableScale>
        </View>
      </FadeIn>

      {(alerts.data ?? []).map((a) => (
        <PressableScale key={a.id} onPress={() => router.push(`/destination/${a.destination_slug}`)} scaleTo={0.98} accessibilityRole="button" style={{ paddingHorizontal: 24 }}>
          <AlertBanner kind={a.kind} body={`${a.destination}: ${a.body}`} />
        </PressableScale>
      ))}

      <FadeIn index={1} style={{ paddingHorizontal: 24, gap: 8, zIndex: 5 }}>
        <View style={[styles.search, shadowSoft]}>
          <Ionicons name="search" size={20} color={C.muted} />
          <TextInput
            value={query}
            onChangeText={(t) => {
              smooth(180);
              setQuery(t);
            }}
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
            <Ionicons name="filter-outline" size={19} color={C.white} />
          </PressableScale>
        </View>
        {query.trim() ? (
          <View style={[styles.results, shadowSoft]}>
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
          </View>
        ) : null}
      </FadeIn>

      <FadeIn index={1} style={styles.tools}>
        {(
          [
            ['chatbox-outline', 'Translate', '#EEF4FF', C.primary, () => router.push('/translate')],
            ['cash-outline', 'Money', '#EEF4FF', C.primary, () => router.push('/money')],
            [
              'book-outline',
              'Tips',
              '#EEF4FF',
              C.primary,
              () => {
                // On a trip: that place. Otherwise the screen finds the destination nearest to you.
                router.push(`/local/${trip?.destination.slug ?? 'near'}`);
              },
            ],
            ['shield-outline', 'Safety', '#EEF4FF', C.primary, () => router.push(trip ? { pathname: '/safety', params: { place: trip.destination.slug } } : '/safety')],
          ] as [IconName, string, string, string, () => void][]
        ).map(([icon, label, bg, ink, go]) => (
          <PressableScale key={label} onPress={go} accessibilityRole="button" accessibilityLabel={label} outerStyle={{ flex: 1 }} style={[styles.tool, { backgroundColor: bg }]}>
            <Ionicons name={icon} size={22} color={ink} />
            <T size={12} weight="700" color={C.ink}>
              {label}
            </T>
          </PressableScale>
        ))}
      </FadeIn>

      {/* Top: today, your trip, a booking, or an invitation to plan */}
      <FadeIn index={2} style={{ gap: 22 }}>
        {finding ? (
          <Skeleton style={{ height: 180, borderRadius: 16, marginHorizontal: 24 }} />
        ) : trip && live != null ? (
          <TodayCard trip={trip} day={live} weather={todayWeather} />
        ) : trip ? (
          <>
            <TripCard trip={trip} policy={stayInfo.data?.cancellation} />
          </>
        ) : booking ? (
          <BookingCard b={booking} policy={bookingStay.data?.cancellation} />
        ) : (
          <PlanCta />
        )}
      </FadeIn>

      <FadeIn index={3}>
        {places.data ? (
          <Trending places={places.data} interests={user?.interests ?? []} />
        ) : (
          <View style={{ flexDirection: 'row', gap: CARD_GAP, paddingHorizontal: 24 }}>
            <Skeleton style={[styles.trend, { borderRadius: 26 }]} />
            <Skeleton style={[styles.trend, { borderRadius: 26 }]} />
          </View>
        )}
      </FadeIn>

      {trip ? (
        <FadeIn index={4}>
          <YourPlan trip={trip} weather={weather.data ?? []} startDay={live ?? 0} />
        </FadeIn>
      ) : !finding && places.data ? (
        <FadeIn index={4}>
          <StartToday
            place={places.data.find((d) => d.slug === bookingStay.data?.destination_slug) ?? places.data.find((d) => d.status !== 'soon') ?? null}
            savedCount={saved.data?.length ?? 0}
            tripCount={tripList.length}
            bookingCount={bookings.data?.filter(LIVE).length ?? 0}
          />
        </FadeIn>
      ) : null}

      {toSave ? (
        <FadeIn index={5}>
          <SaveTripCard trip={toSave} />
        </FadeIn>
      ) : null}

      {toRate ? (
        <FadeIn index={5}>
          <RateCard key={toRate.d.slug} d={toRate.d} month={toRate.month} />
        </FadeIn>
      ) : null}

      {saved.data && places.data ? (
        <FadeIn index={6}>
          {saved.data.length ? <SavedRow items={saved.data} /> : <SaveIdeas places={places.data} onSaved={() => saved.reload(true)} />}
        </FadeIn>
      ) : null}

      <FadeIn index={7}>
        {trip ? (
          <Around
            title={stay ? 'Near your stay' : `Around ${trip.destination.name}`}
            sub={stay ? `Around ${stay.business_name}` : 'Book a stay to see what’s around it'}
            slug={trip.destination.slug}
            near={near ?? { lat: trip.destination.lat, lng: trip.destination.lng }}
            skipId={stay?.business_id}
            where={stay ? 'near your stay' : `in ${trip.destination.name}`}
          />
        ) : booking && bookingStay.data?.destination_slug ? (
          <Around
            title="Near your stay"
            sub={`Around ${booking.business_name}`}
            slug={bookingStay.data.destination_slug}
            near={bookingStay.data.lat != null && bookingStay.data.lng != null ? { lat: bookingStay.data.lat, lng: bookingStay.data.lng } : null}
            skipId={booking.business_id}
            where="near your stay"
          />
        ) : places.data ? (
          <NearYou places={places.data} />
        ) : null}
      </FadeIn>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  bellBadge: { position: 'absolute', top: -2, right: -2, minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 4, backgroundColor: C.red, borderWidth: 2, borderColor: C.white, alignItems: 'center', justifyContent: 'center' },
  tools: { flexDirection: 'row', gap: 10, paddingHorizontal: 24, marginTop: -10 },
  tool: { alignItems: 'center', gap: 6, paddingVertical: 14, borderRadius: 18, width: '100%' },
  yellow: { borderRadius: 16, padding: 16, backgroundColor: '#FFF4CC', borderWidth: 1, borderColor: '#FFD966', gap: 10 },
  yDot: { width: 22, height: 22, borderRadius: 11, backgroundColor: '#0B1B3A', alignItems: 'center', justifyContent: 'center' },
  yBtn: { height: 42, borderRadius: 12, backgroundColor: '#0B1B3A', alignItems: 'center', justifyContent: 'center', width: '100%' },
  yGhost: { height: 42, borderRadius: 12, borderWidth: 1.5, borderColor: '#0B1B3A', alignItems: 'center', justifyContent: 'center', width: '100%' },
  bell: { width: 44, height: 44, borderRadius: 22, borderWidth: 1, borderColor: C.line, backgroundColor: C.white, alignItems: 'center', justifyContent: 'center' },
  avatar: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  search: { height: 54, borderRadius: 18, borderWidth: 1.5, borderColor: C.line, backgroundColor: C.white, flexDirection: 'row', alignItems: 'center', paddingLeft: 16, paddingRight: 6, gap: 10 },
  searchInput: { flex: 1, fontSize: 16, color: C.ink, paddingVertical: 0 },
  clear: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center' },
  filter: { width: 42, height: 42, borderRadius: 13, backgroundColor: C.primary, alignItems: 'center', justifyContent: 'center' },
  results: { borderRadius: 18, backgroundColor: C.white, borderWidth: 1, borderColor: C.line, overflow: 'hidden' },
  resultRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 13 },
  trip: { borderRadius: 24, padding: 18, gap: 12, overflow: 'hidden' },
  tripCircle: { position: 'absolute', width: 200, height: 200, borderRadius: 100, right: -70, top: -90, backgroundColor: 'rgba(255,255,255,0.12)' },
  tripWhen: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 10, backgroundColor: 'rgba(255,255,255,0.18)' },
  liveDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#4ADE80' },
  todayBtn: { height: 46, borderRadius: 14, backgroundColor: C.white, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  todayGhost: { height: 46, borderRadius: 14, borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.35)', alignItems: 'center', justifyContent: 'center' },
  nextRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingTop: 12, borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.14)' },
  card: { padding: 16, borderRadius: 22, backgroundColor: C.white, borderWidth: 1, borderColor: C.line, gap: 10 },
  box: { width: 22, height: 22, borderRadius: 7, borderWidth: 2, borderColor: '#94A3B8', backgroundColor: C.white, alignItems: 'center', justifyContent: 'center' },
  boxOn: { backgroundColor: C.primary, borderColor: C.primary },
  dayCell: { height: 60, borderRadius: 14, borderWidth: 1, borderColor: C.line, backgroundColor: C.white, alignItems: 'center', justifyContent: 'center', gap: 2 },
  dayCellOn: { borderColor: C.primary, backgroundColor: '#EEF4FF' },
  wxLine: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, borderTopWidth: 1, borderBottomWidth: 1, borderColor: '#D9E3F2' },
  nudgeRow: { minHeight: 68, paddingVertical: 14, paddingHorizontal: 16, borderRadius: 18, borderWidth: 1, borderColor: C.line, backgroundColor: C.white, flexDirection: 'row', alignItems: 'center', gap: 14 },
  checkTile: { width: 38, height: 38, borderRadius: 12, backgroundColor: '#EEF4FF', alignItems: 'center', justifyContent: 'center' },
  addDay: { minHeight: 48, borderRadius: 18, borderWidth: 1.5, borderStyle: 'dashed', borderColor: '#93C5FD', alignItems: 'center', justifyContent: 'center' },
  pill: { height: 40, paddingHorizontal: 16, borderRadius: 20, backgroundColor: C.white, borderWidth: 1, borderColor: C.line, justifyContent: 'center' },
  pillSmall: { height: 34, paddingHorizontal: 14, borderRadius: 17, backgroundColor: C.white, borderWidth: 1, borderColor: C.line, justifyContent: 'center' },
  pillOn: { backgroundColor: '#1D4ED8', borderColor: '#1D4ED8' },
  pillDark: { backgroundColor: '#1D4ED8', borderColor: '#1D4ED8' },
  bookBtn: { height: 32, paddingHorizontal: 14, borderRadius: 10, borderWidth: 1.5, borderColor: '#1D4ED8', justifyContent: 'center' },
  trend: { width: CARD_W, height: 290, borderRadius: 26, overflow: 'hidden' },
  trendCircle: { position: 'absolute', width: 220, height: 220, borderRadius: 110, right: -90, top: -80, backgroundColor: 'rgba(255,255,255,0.16)' },
  trendShade: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 170 },
  seeAllCard: { width: 140, alignSelf: 'stretch', borderRadius: 24, borderWidth: 1.5, borderColor: C.line, borderStyle: 'dashed', alignItems: 'center', justifyContent: 'center', gap: 6, padding: 12 },
  rank: { position: 'absolute', top: 14, left: 14, flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 9, paddingVertical: 5, borderRadius: 11, backgroundColor: 'rgba(234,88,12,0.92)' },
  temp: { position: 'absolute', top: 14, right: 14, paddingHorizontal: 9, paddingVertical: 5, borderRadius: 11, backgroundColor: 'rgba(255,255,255,0.92)' },
  trendText: { position: 'absolute', left: 16, right: 16, bottom: 16, gap: 6 },
  ratingPill: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 10, backgroundColor: 'rgba(15,23,42,0.45)' },
  memoryBanner: { padding: 14, borderRadius: 18, backgroundColor: '#FFF4CC', borderWidth: 1, borderColor: '#FFD966', flexDirection: 'row', alignItems: 'center', gap: 12 },
  memoryIcon: { width: 42, height: 42, borderRadius: 13, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
  rateArt: { width: 44, height: 44, borderRadius: 14 },
  star: { height: 44, borderRadius: 12, borderWidth: 1, borderColor: C.line, backgroundColor: '#F8FAFC', alignItems: 'center', justifyContent: 'center', width: '100%' },
  starOn: { borderColor: '#F59E0B', backgroundColor: '#FEF3C7' },
  saved: { width: 156, padding: 8, paddingBottom: 12, borderRadius: 16, backgroundColor: C.white, borderWidth: 1, borderColor: C.line, gap: 8 },
  saveMark: { position: 'absolute', top: 14, right: 14 },
  saveMarkBtn: { width: 34, height: 34, borderRadius: 17, backgroundColor: C.white, alignItems: 'center', justifyContent: 'center' },
  savedArt: { height: 92, borderRadius: 11, overflow: 'hidden' },
  placeRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingLeft: 12, paddingRight: 14, borderRadius: 16, backgroundColor: C.white, borderWidth: 1, borderColor: C.line },
  placeTile: { width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  emptyRow: { padding: 16, borderRadius: 18, backgroundColor: C.white, borderWidth: 1, borderColor: C.line },
  nothing: { paddingVertical: 20, paddingHorizontal: 16, borderRadius: 16, backgroundColor: C.white, borderWidth: 1, borderColor: C.line, alignItems: 'center', gap: 6 },
  nothingIcon: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#F1F5F9', alignItems: 'center', justifyContent: 'center' },
  solidBtn: { marginTop: 4, height: 40, paddingHorizontal: 16, borderRadius: 12, backgroundColor: C.primary, justifyContent: 'center' },
});

import { Ionicons } from '@expo/vector-icons';
import * as Location from 'expo-location';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Image, Linking, Platform, RefreshControl, ScrollView, StyleSheet, TextInput, View, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AlertBanner } from '../../src/ComingSoon';
import { api, errorMessage, mediaUrl } from '../../src/api';
import { useAuth } from '../../src/auth';
import { addDays, dayName, hhmm, isoDate, money, parseDate, shortDate } from '../../src/format';
import { SectionHead, countLabel, dateRange, daysUntil, gradientFor, haversine, serviceMeta, shadowBlue, shadowCard, shadowSoft, soonLabel } from '../../src/kit';
import { checklist, todayIndex, useTrips } from '../../src/trips';
import type { Booking, DestinationCard, Interest, PlanItem, SavedItem, TripDetail } from '../../src/types';
import { C, FadeIn, haptic, type IconName, Nudge, PressableScale, Skeleton, smooth, T, useToast } from '../../src/ui';
import { useAsync } from '../../src/useAsync';
import { type DayWeather, forecast } from '../../src/weather';

// ---------- small helpers ----------

function greeting(): string {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
}

const CARD_W = 236;
const CARD_GAP = 14;
const LIVE = (b: Booking) => !['cancelled', 'refunded', 'expired'].includes(b.status);
const PAID = (b: Booking) => ['held', 'checked_in', 'completed'].includes(b.status);

/** How many trending destinations Home shows. Explore has them all. */
const TRENDING_ON_HOME = 8;

const TREND_CHIPS: { key: 'trend' | 'you' | 'top' | Interest; label: string }[] = [
  { key: 'trend', label: '🔥 Trending' },
  { key: 'you', label: 'For you' },
  { key: 'top', label: '★ Top rated' },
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
      <T size={small ? 13 : 14} weight={on ? '700' : '600'} color={on ? C.white : C.ink}>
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
        <Ionicons name="checkmark" size={15} color={C.white} />
      </Animated.View>
    </View>
  );
}

// ---------- the top card ----------

function TripCard({ trip }: { trip: TripDetail }) {
  const stay = trip.bookings.find(LIVE);
  const paid = trip.bookings.some(PAID);
  const days = trip.start_date ? daysUntil(trip.start_date) : null;
  const when = days == null ? 'No dates yet' : days === 0 ? 'Today' : days === 1 ? 'Tomorrow' : `in ${days} days`;
  const people = `${trip.adults} ${trip.adults === 1 ? 'adult' : 'adults'}${trip.kids ? `, ${trip.kids} ${trip.kids === 1 ? 'kid' : 'kids'}` : ''}`;
  return (
    <PressableScale onPress={() => router.navigate('/profile')} scaleTo={0.98} accessibilityRole="button" style={{ marginHorizontal: 24 }}>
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
            {stay?.business_name ?? trip.destination.name}
          </T>
          <T size={14} color="rgba(255,255,255,0.9)">
            {[trip.destination.name, trip.start_date && trip.end_date ? dateRange(trip.start_date, trip.end_date) : `${trip.day_count} days`, people].join(' · ')}
          </T>
        </View>
        <View style={styles.between}>
          <View style={styles.tripBadge}>
            <Ionicons name={paid ? 'checkmark' : stay ? 'time-outline' : 'bed-outline'} size={14} color={paid ? '#15803D' : C.amberInk} />
            <T size={12} weight="700" color={paid ? '#15803D' : C.amberInk}>
              {!stay ? 'No stay booked yet' : paid ? 'Paid · room held for you' : 'Waiting for payment'}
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

/** The trip card for a stay you booked without making a trip. */
function BookingCard({ b }: { b: Booking }) {
  const days = daysUntil(b.check_in);
  const when = b.status === 'checked_in' ? 'Happening now' : days <= 0 ? 'Today' : days === 1 ? 'Tomorrow' : `in ${days} days`;
  return (
    <PressableScale onPress={() => router.push(`/booking/${b.id}`)} scaleTo={0.98} accessibilityRole="button" style={{ marginHorizontal: 24 }}>
      <LinearGradient colors={['#1D4ED8', '#2563EB', '#38BDF8']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.trip, shadowBlue]}>
        <View style={styles.tripCircle} />
        <View style={styles.between}>
          <T size={12} weight="700" color="rgba(255,255,255,0.85)" style={{ letterSpacing: 0.6 }}>
            YOUR NEXT STAY
          </T>
          <View style={styles.tripWhen}>
            <T size={12} weight="700" color={C.white}>
              {when}
            </T>
          </View>
        </View>
        <T size={20} weight="700" color={C.white}>
          {b.business_name}
        </T>
        <T size={14} color="rgba(255,255,255,0.9)">
          {dateRange(b.check_in, b.check_out)} · {b.guests} {b.guests === 1 ? 'guest' : 'guests'}
        </T>
        <T size={13} weight="700" color={C.white}>
          Plan your days in Profile →
        </T>
      </LinearGradient>
    </PressableScale>
  );
}

function PlanCta() {
  return (
    <PressableScale haptic="firm" onPress={() => router.push('/trip/new')} scaleTo={0.98} accessibilityRole="button" style={[styles.cta, { marginHorizontal: 24 }]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={styles.ctaIcon}>
          <Ionicons name="airplane" size={24} color={C.white} />
        </View>
        <View style={{ flex: 1 }}>
          <T size={18} weight="700" color="#1E3A8A">
            Plan your next trip
          </T>
          <T size={13} color={C.primary}>
            Pick a place and dates. Romoa helps with the rest.
          </T>
        </View>
      </View>
      <View style={styles.ctaBtn}>
        <T size={15} weight="700" color={C.white}>
          + Plan a trip
        </T>
      </View>
    </PressableScale>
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
      <LinearGradient colors={['#0F172A', '#1E3A8A', '#1D4ED8']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.trip, shadowCard]}>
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
              {weather ? `${weather.icon} ${weather.high}° · ` : ''}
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
              {items.length ? 'All done for today 🎉' : 'A free day'}
            </T>
            <PressableScale
              haptic="firm"
              onPress={() => router.push({ pathname: '/memory/[trip]/[day]', params: { trip: trip.id, day: String(day) } })}
              style={[styles.todayBtn, { alignSelf: 'flex-start', paddingHorizontal: 16 }]}
            >
              <Ionicons name="images-outline" size={16} color={C.primary} />
              <T size={14} weight="700">
                Save today as a memory
              </T>
            </PressableScale>
          </View>
        )}
      </LinearGradient>
    </View>
  );
}

/** Before the trip: days to go and the next few things to do. */
function Countdown({ trip }: { trip: TripDetail }) {
  const { user } = useAuth();
  const { run, apply } = useTrips();
  const toast = useToast();
  const all = checklist(trip, !!user?.needs.includes('kids'));
  const left = all.filter((c) => !c.on);
  // Keep the same three on screen while you tick them; move on once all three are done.
  const candidates = all.filter((c) => !(c.key === 'paid' && c.on));
  const firstThree = candidates.slice(0, 3);
  const shown = firstThree.every((c) => c.on) ? candidates.filter((c) => !c.on).slice(0, 3) : firstThree;
  const pct = Math.round(((all.length - left.length) / all.length) * 100);
  const days = trip.start_date ? daysUntil(trip.start_date) : null;
  const bar = useRef(new Animated.Value(pct)).current;
  useEffect(() => {
    Animated.timing(bar, { toValue: pct, duration: 450, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start();
  }, [pct, bar]);
  if (days == null || days < 0) return null;

  const tick = async (key: (typeof all)[number]['key'], on: boolean) => {
    if (key === 'paid') {
      router.navigate({ pathname: '/book', params: { dest: trip.destination.slug } });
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
    <View style={[styles.card, { marginHorizontal: 24, marginTop: -8 }]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={styles.daysBox}>
          <T size={20} weight="700" color={C.amberInk} style={{ lineHeight: 22 }}>
            {days}
          </T>
          <T size={10} weight="700" color={C.amberInk}>
            {days === 1 ? 'DAY' : 'DAYS'}
          </T>
        </View>
        <View style={{ flex: 1 }}>
          <T size={15} weight="700">
            {days === 0 ? 'Today’s the day' : `${days} ${days === 1 ? 'day' : 'days'} to go`} · {left.length ? `${left.length} ${left.length === 1 ? 'thing' : 'things'} left` : 'all set'}
          </T>
          <T size={13} color={C.muted}>
            Trip ready: {pct}%
          </T>
        </View>
      </View>
      <View style={styles.track}>
        <Animated.View style={[styles.fill, { width: bar.interpolate({ inputRange: [0, 100], outputRange: ['0%', '100%'] }) }]} />
      </View>
      {shown.map((c) => (
        <PressableScale key={c.key} haptic={false} onPress={() => tick(c.key, c.on)} accessibilityRole="checkbox" accessibilityState={{ checked: c.on }} style={styles.nudge}>
          <Check on={c.on} />
          <T size={14} color={c.on ? C.faint : C.ink} style={{ flex: 1, textDecorationLine: c.on ? 'line-through' : 'none' }}>
            {c.label}
          </T>
          {c.key === 'paid' ? <Ionicons name="chevron-forward" size={16} color={C.slate} /> : null}
        </PressableScale>
      ))}
    </View>
  );
}

// ---------- trending, with ratings ----------

function TrendCard({ d, rank, x, index }: { d: DestinationCard; rank: number; x: Animated.Value; index: number }) {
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
        <LinearGradient colors={gradientFor(d.slug, rank - 1)} start={{ x: 0.3, y: 0 }} end={{ x: 0.7, y: 1 }} style={StyleSheet.absoluteFill} />
        {d.cover_url ? <Image source={{ uri: mediaUrl(d.cover_url) }} style={StyleSheet.absoluteFill} accessibilityIgnoresInvertColors /> : null}
        <View style={styles.trendCircle} />
        <LinearGradient colors={['rgba(15,23,42,0)', 'rgba(15,23,42,0.55)']} style={styles.trendShade} />
        <View style={styles.rank}>
          <Ionicons name={soon ? 'time-outline' : 'trending-up'} size={13} color={C.white} />
          <T size={12} weight="700" color={C.white}>
            {soon ? 'Soon' : `#${rank}`}
          </T>
        </View>
        <View style={styles.trendText}>
          <T size={24} weight="700" color={C.white} style={{ letterSpacing: -0.6, lineHeight: 28 }}>
            {d.name}
          </T>
          <T size={14} weight="500" color="rgba(255,255,255,0.92)">
            {d.country}
          </T>
          {d.rating != null ? (
            <View style={styles.ratingPill}>
              <T size={12} weight="700" color="#FDE68A">
                ★
              </T>
              <T size={12} weight="700" color={C.white}>
                {d.rating.toFixed(1)} · {countLabel(d.rating_count)} {d.rating_count === 1 ? 'rating' : 'ratings'}
              </T>
            </View>
          ) : null}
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
  const [chip, setChip] = useState<'trend' | 'you' | 'top' | Interest>('trend');
  const x = useRef(new Animated.Value(0)).current;
  // The server sends destinations in trending order; Home shows only the top ones.
  const list = useMemo(() => {
    let out: DestinationCard[];
    if (chip === 'trend') out = places;
    else if (chip === 'top') out = [...places].filter((d) => d.rating_count > 0).sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0) || b.rating_count - a.rating_count);
    else if (chip !== 'you') out = places.filter((d) => d.interests.includes(chip));
    else {
      const score = (d: DestinationCard) => d.interests.filter((i) => interests.includes(i)).length;
      out = [...places].sort((a, b) => score(b) - score(a));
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
              <TrendCard d={d} index={i} x={x} rank={chip === 'top' ? i + 1 : places.indexOf(d) + 1} />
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
    note: w.high >= 25 ? 'Good for the beach or the pool · bring sun hats' : w.high >= 15 ? 'Good for walking around' : 'Bring a warm layer',
    warn: false,
  };
}

function YourPlan({ trip, weather, startDay }: { trip: TripDetail; weather: DayWeather[]; startDay: number }) {
  const { run, apply } = useTrips();
  const toast = useToast();
  const [day, setDay] = useState(startDay);
  useEffect(() => setDay(startDay), [startDay, trip.id]);
  const items = trip.items.filter((i) => i.day === day);
  const done = items.filter((i) => i.done).length;
  const start = trip.start_date ? parseDate(trip.start_date) : null;
  const wxFor = (i: number) => (start ? weather.find((w) => w.date === isoDate(addDays(start, i))) : undefined);
  const w = wxFor(day);
  const line = w ? weatherLine(w, items, day) : null;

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
    <View style={{ gap: 12 }}>
      <SectionHead
        title="Your plan"
        sub={items.length ? `${done} of ${items.length} done · tick them off, then save the day as a memory` : 'A free day'}
        action="All plans"
        onAction={() => router.navigate('/profile')}
      />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingHorizontal: 24, paddingTop: 2, paddingBottom: 10 }}>
        {Array.from({ length: trip.day_count }, (_, i) => {
          const on = i === day;
          const wx = wxFor(i);
          return (
            <PressableScale
              key={i}
              onPress={() => {
                smooth(200);
                setDay(i);
              }}
              haptic="select"
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              style={[styles.dayChip, on ? styles.dayChipOn : null]}
            >
              <T size={12} weight="600" color={on ? 'rgba(255,255,255,0.85)' : C.muted}>
                {start ? dayName(addDays(start, i)) : ' '}
              </T>
              <T size={16} weight="700" color={on ? C.white : C.ink}>
                Day {i + 1}
              </T>
              <T size={12} weight="600" color={on ? 'rgba(255,255,255,0.9)' : C.muted}>
                {wx ? `${wx.icon} ${wx.high}°` : ' '}
              </T>
            </PressableScale>
          );
        })}
      </ScrollView>
      {line ? (
        <FadeIn key={`wx-${day}`} style={[styles.wx, line.warn ? styles.wxWarn : null]}>
          <View style={{ flex: 1 }}>
            <T size={14} weight="700" color={line.warn ? C.amberInk : '#1E3A8A'}>
              {line.title}
            </T>
            <T size={12} color={line.warn ? C.amberInk : C.primary}>
              {line.note}
            </T>
          </View>
        </FadeIn>
      ) : null}
      <View style={styles.planCard}>
        {items.length ? (
          items.map((it, i) => (
            <PressableScale
              key={it.id}
              haptic={false}
              scaleTo={0.99}
              onPress={() => toggle(it)}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: it.done }}
              accessibilityLabel={`${hhmm(it.at)} ${it.title}`}
              style={[styles.planRow, i < items.length - 1 ? styles.planLine : null]}
            >
              <Check on={it.done} />
              <T size={13} weight="700" color={it.done ? C.slate : it.kind === 'photo' ? '#B45309' : C.primary} style={{ width: 44 }}>
                {hhmm(it.at)}
              </T>
              <View style={{ flex: 1, gap: 2, opacity: it.done ? 0.55 : 1 }}>
                <T size={14} weight="700" style={{ textDecorationLine: it.done ? 'line-through' : 'none' }}>
                  {it.title}
                </T>
                {it.note ? (
                  <T size={13} color={C.muted}>
                    {it.note}
                  </T>
                ) : null}
              </View>
            </PressableScale>
          ))
        ) : (
          <View style={styles.planRow}>
            <T size={14} color={C.muted}>
              Nothing planned for this day yet.
            </T>
          </View>
        )}
        {items.length > 0 && done === items.length ? (
          <FadeIn>
            <PressableScale
              haptic="firm"
              onPress={() => router.push({ pathname: '/memory/[trip]/[day]', params: { trip: trip.id, day: String(day) } })}
              style={styles.memoryBanner}
            >
              <View style={styles.memoryIcon}>
                <Ionicons name="images" size={18} color={C.white} />
              </View>
              <View style={{ flex: 1 }}>
                <T size={14} weight="700" color="#78350F">
                  Day {day + 1} done · save it as a memory
                </T>
                <T size={12} color="#92400E">
                  Add photos and write what happened
                </T>
              </View>
              <Ionicons name="chevron-forward" size={16} color="#92400E" />
            </PressableScale>
          </FadeIn>
        ) : null}
        <PressableScale onPress={() => router.navigate('/profile')} accessibilityRole="button" style={styles.addRow}>
          <T size={14} weight="700" color={C.primary}>
            + Add to Day {day + 1}
          </T>
        </PressableScale>
      </View>
    </View>
  );
}

function NoPlans() {
  return (
    <View style={{ gap: 12 }}>
      <SectionHead title="Your plan" />
      <View style={[styles.card, { marginHorizontal: 24, alignItems: 'center', paddingVertical: 20 }]}>
        <View style={styles.emptyIcon}>
          <Ionicons name="calendar-outline" size={24} color={C.primary} />
        </View>
        <T size={16} weight="700">
          No plans yet
        </T>
        <T size={13} color={C.muted} style={{ textAlign: 'center', lineHeight: 19 }}>
          Plan a trip, then tick off each day as you go: stays, services, photo spots and your own plans.
        </T>
        <PressableScale haptic="firm" onPress={() => router.push('/trip/new')} style={styles.smallPrimary}>
          <T size={14} weight="700" color={C.white}>
            Plan a trip
          </T>
        </PressableScale>
      </View>
    </View>
  );
}

// ---------- rate a place you've been ----------

const STAR_WORDS = ['Poor', 'Okay', 'Good', 'Great', 'Amazing'];

function RateCard({ d, month }: { d: DestinationCard; month: string }) {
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
        <LinearGradient colors={gradientFor(d.slug)} style={styles.rateArt} />
        <View style={{ flex: 1 }}>
          <T size={15} weight="700">
            How was {d.name}?
          </T>
          <T size={13} color={C.muted}>
            You were there in {month}. Your rating helps rank the best places.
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
              <T size={22} color={on ? '#F59E0B' : '#CBD5E1'} style={{ lineHeight: 26 }}>
                ★
              </T>
            </PressableScale>
          );
        })}
      </View>
      <T size={13} weight="600" color={result ? C.green : C.faint}>
        {result && mine
          ? `Thanks! You rated ${d.name} ${STAR_WORDS[mine - 1].toLowerCase()}. It now has ★ ${result.rating?.toFixed(1)} from ${result.count} ratings.`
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
  return (
    <View style={{ gap: 12 }}>
      <View style={[styles.between, { paddingHorizontal: 24 }]}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <View style={styles.savedIcon}>
            <Ionicons name="bookmark" size={15} color={C.primary} />
          </View>
          <T size={19} weight="700" style={{ letterSpacing: -0.3 }}>
            Saved
          </T>
        </View>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingHorizontal: 24, paddingBottom: 4 }}>
        {items.map((s, i) => (
          <FadeIn key={`${s.kind}-${s.id}`} index={i}>
            <PressableScale onPress={() => go(s)} scaleTo={0.97} style={styles.saved}>
              <LinearGradient
                colors={s.kind === 'service' && s.business_kind ? [serviceMeta(s.business_kind).color, '#1E3A8A'] : gradientFor(s.kind === 'destination' ? s.id : s.name)}
                style={styles.savedArt}
              >
                <View style={styles.savedKind}>
                  <T size={11} weight="700" color={C.white}>
                    {label[s.kind]}
                  </T>
                </View>
                <View style={styles.savedMark}>
                  <Ionicons name="bookmark" size={13} color={C.primary} />
                </View>
              </LinearGradient>
              <View style={{ padding: 10, paddingTop: 8, gap: 2 }}>
                <T size={14} weight="700" lines={1}>
                  {s.name}
                </T>
                <T size={12} color={C.muted} lines={1}>
                  {[s.rating != null ? `★ ${s.rating.toFixed(1)}` : null, s.sub].filter(Boolean).join(' · ')}
                </T>
              </View>
            </PressableScale>
          </FadeIn>
        ))}
      </ScrollView>
    </View>
  );
}

// ---------- around your stay / near you ----------

type Kind = 'all' | 'stays' | 'photo' | 'services';
type AroundRow = { key: string; kind: Exclude<Kind, 'all'>; name: string; sub: string; badge: string; km: number | null; go: () => void };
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
  const walk = (k: number | null) => (k == null ? '' : k < 1.5 ? `${Math.max(1, Math.round(k * 12))} min walk` : `${k.toFixed(1)} km`);

  const rows: AroundRow[] = [];
  for (const p of data.data?.places ?? []) {
    if (p.kind !== 'photo') continue;
    rows.push({ key: `p${p.id}`, kind: 'photo', name: p.name, sub: ['Photo spot', walk(p.distance_km)].filter(Boolean).join(' · '), badge: p.best_time || 'Photo', km: p.distance_km, go: () => router.navigate({ pathname: '/map', params: { dest: slug, focus: `place:${p.id}` } }) });
  }
  for (const v of data.data?.services ?? []) {
    rows.push({ key: `v${v.id}`, kind: 'services', name: v.name, sub: ['Service', walk(v.distance_km), v.tagline.toLowerCase()].filter(Boolean).join(' · '), badge: 'Book', km: v.distance_km, go: () => router.push(`/service/${v.id}`) });
  }
  for (const st of data.data?.stays ?? []) {
    if (st.id === skipId) continue;
    rows.push({ key: `s${st.id}`, kind: 'stays', name: st.name, sub: ['Stay', walk(st.distance_km), st.needs_supported.slice(0, 2).join(', ')].filter(Boolean).join(' · '), badge: st.fit != null ? `${st.fit} fit` : money(st.from_price_cents, st.currency), km: st.distance_km, go: () => router.push(`/stay/${st.id}`) });
  }
  const within = near ? rows.filter((r) => r.km == null || r.km <= 25) : rows;
  const shown = within.filter((r) => kind === 'all' || r.kind === kind).sort((a, b) => (a.km ?? 999) - (b.km ?? 999)).slice(0, 6);
  const tile = { stays: [C.sky, C.primary, 'bed-outline'], photo: [C.amberSoft, C.amberInk, 'camera-outline'], services: ['#EDE9FE', '#6D28D9', 'flower-outline'] } as const;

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
                  <Ionicons name={tile[r.kind][2]} size={22} color={tile[r.kind][1]} />
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <T size={15} weight="700" lines={1}>
                    {r.name}
                  </T>
                  <T size={13} color={C.muted} lines={1}>
                    {r.sub}
                  </T>
                </View>
                <View style={[styles.badge, { backgroundColor: r.kind === 'services' ? C.soft : C.amberSoft }]}>
                  <T size={12} weight="700" color={r.kind === 'services' ? C.primary : C.amberInk}>
                    {r.badge}
                  </T>
                </View>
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
          <PressableScale onPress={() => router.navigate('/explore')} style={styles.softBtn}>
            <T size={14} weight="700" color={C.primary}>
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
            <PressableScale onPress={() => locate(true)} style={styles.softBtn}>
              <T size={14} weight="700" color={C.primary}>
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
  const { current, trips: tripList, refresh: refreshTrips } = useTrips();
  const insets = useSafeAreaInsets();
  const [query, setQuery] = useState('');
  const places = useAsync(() => api.destinations(), [user?.id, user?.needs.join(',')]);
  const bookings = useAsync(() => api.bookings(), [user?.id]);
  const saved = useAsync(() => api.saved(), [user?.id]);

  // The trip on Home: the one open in the planner, if it hasn't ended.
  const trip = current && (!current.end_date || daysUntil(current.end_date) >= 0) ? current : null;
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
      if (d && d.my_rating == null) return { d, month: shortDate(t.start_date ?? t.end_date ?? '').split(' ')[2] ?? '' };
    }
    return null;
  }, [tripList, places.data]);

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
      contentContainerStyle={{ paddingTop: insets.top + 16, paddingBottom: insets.bottom + 130, gap: 22 }}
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
          <PressableScale
            onPress={() => router.push('/messages')}
            accessibilityRole="button"
            accessibilityLabel={newMessages ? `Messages, ${newMessages} new` : 'Messages'}
            style={styles.bell}
          >
            <Nudge count={newMessages}>
              <Ionicons name="chatbubble-ellipses-outline" size={20} color={C.ink} />
            </Nudge>
            {newMessages ? (
              <View style={[styles.bellBadge, { backgroundColor: C.primary }]}>
                <T size={10} weight="700" color={C.white} style={{ lineHeight: 13 }}>
                  {newMessages > 9 ? '9+' : newMessages}
                </T>
              </View>
            ) : null}
          </PressableScale>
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
            <LinearGradient colors={[C.primary, '#38BDF8']} start={{ x: 0.2, y: 0 }} end={{ x: 0.8, y: 1 }} style={styles.avatar}>
              <T size={17} weight="700" color={C.white}>
                {firstName.slice(0, 1).toUpperCase() || 'R'}
              </T>
            </LinearGradient>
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
            <Ionicons name="options-outline" size={19} color={C.white} />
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
            ['language', 'Translate', '#EFF6FF', C.primary, () => router.push('/translate')],
            ['cash-outline', 'Money', '#DCFCE7', C.green, () => router.push('/money')],
            [
              'bulb-outline',
              'Local tips',
              '#FEF3C7',
              C.amberInk,
              () => {
                // On a trip: that place. Otherwise the screen finds the destination nearest to you.
                router.push(`/local/${trip?.destination.slug ?? 'near'}`);
              },
            ],
            ['shield-checkmark-outline', 'SOS', '#FEF2F2', C.red, () => router.push(trip ? { pathname: '/safety', params: { place: trip.destination.slug } } : '/safety')],
          ] as [IconName, string, string, string, () => void][]
        ).map(([icon, label, bg, ink, go]) => (
          <PressableScale key={label} onPress={go} accessibilityRole="button" accessibilityLabel={label} style={styles.tool}>
            <View style={[styles.toolIcon, { backgroundColor: bg }]}>
              <Ionicons name={icon} size={22} color={ink} />
            </View>
            <T size={12} weight="600" color={C.body}>
              {label}
            </T>
          </PressableScale>
        ))}
      </FadeIn>

      {/* Top: today, your trip, a booking, or an invitation to plan */}
      <FadeIn index={2} style={{ gap: 22 }}>
        {trip && live != null ? (
          <TodayCard trip={trip} day={live} weather={todayWeather} />
        ) : trip ? (
          <>
            <TripCard trip={trip} />
            <Countdown trip={trip} />
          </>
        ) : booking ? (
          <BookingCard b={booking} />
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

      <FadeIn index={4}>{trip ? <YourPlan trip={trip} weather={weather.data ?? []} startDay={live ?? 0} /> : <NoPlans />}</FadeIn>

      {toRate ? (
        <FadeIn index={5}>
          <RateCard d={toRate.d} month={toRate.month} />
        </FadeIn>
      ) : null}

      {saved.data?.length ? (
        <FadeIn index={6}>
          <SavedRow items={saved.data} />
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
  bellBadge: { position: 'absolute', top: -3, right: -3, minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 4, backgroundColor: C.red, borderWidth: 2, borderColor: C.page, alignItems: 'center', justifyContent: 'center' },
  tools: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 24, marginTop: -6 },
  tool: { alignItems: 'center', gap: 6, width: 74 },
  toolIcon: { width: 54, height: 54, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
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
  tripBadge: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 10, backgroundColor: C.white },
  liveDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#4ADE80' },
  todayBtn: { height: 46, borderRadius: 14, backgroundColor: C.white, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  todayGhost: { height: 46, borderRadius: 14, borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.35)', alignItems: 'center', justifyContent: 'center' },
  nextRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingTop: 12, borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.14)' },
  cta: { borderRadius: 24, padding: 18, gap: 12, backgroundColor: C.soft, borderWidth: 2, borderStyle: 'dashed', borderColor: '#93C5FD' },
  ctaIcon: { width: 48, height: 48, borderRadius: 16, backgroundColor: C.primary, alignItems: 'center', justifyContent: 'center' },
  ctaBtn: { height: 48, borderRadius: 14, backgroundColor: C.primary, alignItems: 'center', justifyContent: 'center' },
  card: { padding: 14, borderRadius: 22, backgroundColor: C.white, borderWidth: 1, borderColor: C.line, gap: 10 },
  daysBox: { width: 52, height: 52, borderRadius: 16, backgroundColor: C.amberSoft, alignItems: 'center', justifyContent: 'center' },
  track: { height: 6, borderRadius: 3, backgroundColor: C.line, overflow: 'hidden' },
  fill: { height: 6, borderRadius: 3, backgroundColor: '#F59E0B' },
  nudge: { minHeight: 40, flexDirection: 'row', alignItems: 'center', gap: 10 },
  box: { width: 24, height: 24, borderRadius: 8, borderWidth: 2, borderColor: C.edge, backgroundColor: C.white, alignItems: 'center', justifyContent: 'center' },
  boxOn: { backgroundColor: C.green, borderColor: C.green },
  pill: { height: 40, paddingHorizontal: 16, borderRadius: 20, backgroundColor: C.white, borderWidth: 1, borderColor: C.line, justifyContent: 'center' },
  pillSmall: { height: 34, paddingHorizontal: 14, borderRadius: 17, backgroundColor: C.white, borderWidth: 1, borderColor: C.line, justifyContent: 'center' },
  pillOn: { backgroundColor: C.primary, borderColor: C.primary },
  pillDark: { backgroundColor: C.ink, borderColor: C.ink },
  trend: { width: CARD_W, height: 300, borderRadius: 26, overflow: 'hidden' },
  trendCircle: { position: 'absolute', width: 220, height: 220, borderRadius: 110, right: -90, top: -80, backgroundColor: 'rgba(255,255,255,0.16)' },
  trendShade: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 170 },
  seeAllCard: { width: 140, alignSelf: 'stretch', borderRadius: 24, borderWidth: 1.5, borderColor: C.line, borderStyle: 'dashed', alignItems: 'center', justifyContent: 'center', gap: 6, padding: 12 },
  rank: { position: 'absolute', top: 14, left: 14, flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 9, paddingVertical: 5, borderRadius: 11, backgroundColor: 'rgba(234,88,12,0.92)' },
  trendText: { position: 'absolute', left: 16, right: 16, bottom: 16, gap: 6 },
  ratingPill: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 10, backgroundColor: 'rgba(15,23,42,0.45)' },
  fitPill: { alignSelf: 'flex-start', paddingHorizontal: 9, paddingVertical: 5, borderRadius: 10, backgroundColor: C.amberSoft },
  dayChip: {
    width: 78,
    paddingVertical: 10,
    borderRadius: 20,
    backgroundColor: C.white,
    borderWidth: 1.5,
    borderColor: C.line,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  dayChipOn: {
    backgroundColor: C.primary,
    borderColor: C.primary,
    ...Platform.select<ViewStyle>({
      ios: { shadowColor: C.primary, shadowOpacity: 0.3, shadowRadius: 8, shadowOffset: { width: 0, height: 6 } },
      default: { elevation: 4 },
    }),
  },
  wx: { marginHorizontal: 24, paddingHorizontal: 12, paddingVertical: 10, borderRadius: 16, backgroundColor: C.soft, flexDirection: 'row', alignItems: 'center', gap: 10 },
  wxWarn: { backgroundColor: C.amberSoft },
  planCard: { marginHorizontal: 24, paddingHorizontal: 16, paddingTop: 6, borderRadius: 22, backgroundColor: C.white, borderWidth: 1, borderColor: C.line },
  planRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, paddingVertical: 12 },
  planLine: { borderBottomWidth: 1, borderBottomColor: '#F1F5F9' },
  memoryBanner: { marginTop: 10, marginBottom: 4, padding: 12, borderRadius: 16, backgroundColor: '#FDE68A', flexDirection: 'row', alignItems: 'center', gap: 12 },
  memoryIcon: { width: 40, height: 40, borderRadius: 13, backgroundColor: '#F59E0B', alignItems: 'center', justifyContent: 'center' },
  addRow: { minHeight: 44, justifyContent: 'center', borderTopWidth: 1, borderTopColor: '#F1F5F9' },
  emptyIcon: { width: 52, height: 52, borderRadius: 26, backgroundColor: C.soft, alignItems: 'center', justifyContent: 'center' },
  smallPrimary: { marginTop: 4, height: 44, paddingHorizontal: 20, borderRadius: 14, backgroundColor: C.primary, justifyContent: 'center' },
  rateArt: { width: 44, height: 44, borderRadius: 14 },
  star: { height: 44, borderRadius: 12, borderWidth: 1, borderColor: C.line, backgroundColor: '#F8FAFC', alignItems: 'center', justifyContent: 'center' },
  starOn: { borderColor: '#F59E0B', backgroundColor: C.amberSoft },
  savedIcon: { width: 30, height: 30, borderRadius: 10, backgroundColor: C.sky, alignItems: 'center', justifyContent: 'center' },
  saved: { width: 140, borderRadius: 18, backgroundColor: C.white, borderWidth: 1, borderColor: C.line, overflow: 'hidden' },
  savedArt: { height: 78 },
  savedKind: { position: 'absolute', top: 8, left: 8, paddingHorizontal: 7, paddingVertical: 3, borderRadius: 8, backgroundColor: 'rgba(15,23,42,0.45)' },
  savedMark: { position: 'absolute', top: 6, right: 6, width: 28, height: 28, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.92)', alignItems: 'center', justifyContent: 'center' },
  placeRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, paddingLeft: 10, paddingRight: 12, borderRadius: 18, backgroundColor: C.white, borderWidth: 1, borderColor: C.line },
  placeTile: { width: 48, height: 48, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  badge: { paddingHorizontal: 9, paddingVertical: 5, borderRadius: 10 },
  emptyRow: { padding: 16, borderRadius: 18, backgroundColor: C.white, borderWidth: 1, borderColor: C.line },
  nothing: { paddingVertical: 20, paddingHorizontal: 16, borderRadius: 18, backgroundColor: C.white, borderWidth: 1.5, borderStyle: 'dashed', borderColor: C.edge, alignItems: 'center', gap: 6 },
  nothingIcon: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#F1F5F9', alignItems: 'center', justifyContent: 'center' },
  softBtn: { marginTop: 4, height: 40, paddingHorizontal: 16, borderRadius: 12, backgroundColor: C.soft, justifyContent: 'center' },
});

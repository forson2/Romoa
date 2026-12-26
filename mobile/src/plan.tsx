// "Add to my plan" from anywhere: pick a day in a small sheet, then the item lands in that day.
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { type ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Easing, Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { api, errorMessage } from './api';
import { addDays, dayName, money, monthName, parseDate } from './format';
import { tripLabel, useTrips } from './trips';
import type { PlanKind, TripDetail } from './types';
import { C, PressableScale, T, haptic, useToast } from './ui';

export interface PlanThing {
  destination_slug: string;
  destination_name?: string;
  title: string;
  note?: string;
  kind: PlanKind;
  at: string; // HH:MM
  business_id?: string | null;
  place_id?: number | null;
}

export function dayTitle(t: { start_date: string | null }, i: number): string {
  if (!t.start_date) return `Day ${i + 1}`;
  const d = addDays(parseDate(t.start_date), i);
  return `${dayName(d)} ${d.getDate()} ${monthName(d)}`;
}

/** Default time for a kind of service, so it lands somewhere sensible in the day. */
export function defaultTime(kind: string): string {
  return ({ spa: '15:00', beauty: '11:00', photographer: '17:30', driver: '09:00', guide: '10:00', chef: '19:30', photo: '17:45', quiet: '16:00', todo: '10:00' } as Record<string, string>)[kind] ?? '12:00';
}

/** Returns `add(thing)` and the sheet to render once in the screen. */
export function useAddToPlan() {
  const { trips, current, apply } = useTrips();
  const toast = useToast();
  const [thing, setThing] = useState<PlanThing | null>(null);
  const [trip, setTrip] = useState<TripDetail | null>(null);
  const [busy, setBusy] = useState<number | null>(null);

  const add = useCallback(
    async (t: PlanThing) => {
      // Prefer the trip you're looking at; otherwise any trip to this place.
      const target =
        current && current.destination.slug === t.destination_slug ? current.id : trips.find((x) => x.destination.slug === t.destination_slug)?.id;
      if (!target) {
        haptic.warning();
        setThing(t);
        setTrip(null);
        return;
      }
      setThing(t);
      try {
        setTrip(current?.id === target ? current : await api.trip(target));
      } catch (e) {
        setThing(null);
        toast(errorMessage(e), 'error');
      }
    },
    [current, trips, toast],
  );

  const close = () => {
    setThing(null);
    setTrip(null);
  };

  const pickDay = async (day: number) => {
    if (!thing || !trip) return;
    setBusy(day);
    try {
      const out = await api.addPlanItem(trip.id, {
        day,
        at: thing.at,
        title: thing.title,
        note: thing.note ?? '',
        kind: thing.kind,
        business_id: thing.business_id ?? null,
        place_id: thing.place_id ?? null,
      });
      apply(out);
      haptic.success();
      toast(`Added to ${dayTitle(out, day)}`);
      close();
    } catch (e) {
      toast(errorMessage(e), 'error');
    } finally {
      setBusy(null);
    }
  };

  const sheet = (
    <PlanSheet visible={!!thing} onClose={close}>
      {thing && !trip ? (
        <View style={{ gap: 12 }}>
          <T size={18} weight="700">
            Plan a trip to {thing.destination_name ?? 'this place'} first
          </T>
          <T color={C.muted}>Your days live in a trip. Make one, then add “{thing.title}” to any day.</T>
          <PressableScale
            haptic="firm"
            onPress={() => {
              const slug = thing.destination_slug;
              close();
              router.push({ pathname: '/trip/new', params: { dest: slug } });
            }}
            style={styles.primary}
          >
            <Ionicons name="add-circle" size={18} color={C.white} />
            <T size={15} weight="700" color={C.white}>
              Plan a trip
            </T>
          </PressableScale>
        </View>
      ) : thing && trip ? (
        <View style={{ gap: 12 }}>
          <View>
            <T size={18} weight="700">
              Add to which day?
            </T>
            <T size={13} color={C.muted}>
              {thing.title} · {tripLabel(trip)} · at {thing.at}
            </T>
          </View>
          <ScrollView style={{ maxHeight: 340 }} contentContainerStyle={{ gap: 8 }}>
            {Array.from({ length: trip.day_count }, (_, i) => {
              const n = trip.items.filter((x) => x.day === i).length;
              const already = trip.items.some((x) => x.day === i && x.title === thing.title);
              return (
                <PressableScale key={i} onPress={() => pickDay(i)} disabled={busy !== null} style={[styles.day, already ? styles.dayDone : null]}>
                  <View style={styles.dayNum}>
                    <T size={13} weight="700" color={C.primary}>
                      {i + 1}
                    </T>
                  </View>
                  <View style={{ flex: 1 }}>
                    <T size={15} weight="700">
                      {dayTitle(trip, i)}
                    </T>
                    <T size={12} color={C.muted}>
                      {already ? 'Already in this day' : n ? `${n} ${n === 1 ? 'thing' : 'things'} planned` : 'Free day'}
                    </T>
                  </View>
                  {busy === i ? (
                    <T size={13} color={C.muted}>
                      Adding…
                    </T>
                  ) : (
                    <Ionicons name="add-circle-outline" size={22} color={C.primary} />
                  )}
                </PressableScale>
              );
            })}
          </ScrollView>
        </View>
      ) : null}
    </PlanSheet>
  );

  return { add, sheet };
}

/** A sheet that slides up from the bottom over a dimmed screen. */
export function PlanSheet({ visible, onClose, children, background }: { visible: boolean; onClose: () => void; children: ReactNode; background?: string }) {
  const insets = useSafeAreaInsets();
  const v = useRef(new Animated.Value(0)).current;
  const [shown, setShown] = useState(visible);

  useEffect(() => {
    if (visible) {
      setShown(true);
      Animated.spring(v, { toValue: 1, useNativeDriver: true, speed: 14, bounciness: 4 }).start();
    } else if (shown) {
      Animated.timing(v, { toValue: 0, duration: 200, easing: Easing.in(Easing.cubic), useNativeDriver: true }).start(() => setShown(false));
    }
  }, [visible, shown, v]);

  return (
    <Modal visible={shown} transparent animationType="none" onRequestClose={onClose} statusBarTranslucent>
      <Animated.View style={[StyleSheet.absoluteFill, styles.dim, { opacity: v }]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Close" />
      </Animated.View>
      <Animated.View
        style={[
          styles.sheet,
          background ? { backgroundColor: background } : null,
          { paddingBottom: insets.bottom + 20, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [500, 0] }) }] },
        ]}
      >
        <View style={styles.grip} />
        {children}
      </Animated.View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  dim: { backgroundColor: 'rgba(15,23,42,0.45)' },
  sheet: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: C.page, borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: 20, paddingTop: 10, gap: 12 },
  grip: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3, backgroundColor: C.edge, marginBottom: 6 },
  primary: { height: 54, borderRadius: 18, backgroundColor: C.primary, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  day: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 16, backgroundColor: C.white, borderWidth: 1, borderColor: C.line },
  dayDone: { borderColor: '#86EFAC', backgroundColor: '#F0FDF4' },
  dayNum: { width: 32, height: 32, borderRadius: 16, backgroundColor: C.soft, alignItems: 'center', justifyContent: 'center' },
});

// ---------- what the trip will roughly cost ----------
/** Everything in one day's plan. */
export function dayCost(trip: TripDetail, day: number): { cents: number; estimated: boolean } {
  const items = trip.items.filter((i) => i.day === day);
  return { cents: items.reduce((n, i) => n + i.cost_cents, 0), estimated: items.some((i) => i.cost_estimated && i.cost_cents > 0) };
}

/** The whole trip: stay (booked, or a typical one) + day plans + other costs. */
export function tripTotal(trip: TripDetail): { cents: number; estimated: boolean } {
  const cents = trip.total_cents ?? trip.stay_cents + (trip.stay_estimate_cents ?? 0) + trip.services_cents + (trip.other_cents ?? 0);
  return { cents, estimated: !!trip.estimated };
}

/** "≈ $120" for Romoa's estimates, "$120" for amounts you typed or paid. */
export function costLabel(cents: number, currency: string, estimated: boolean): string {
  const m = money(Math.round(cents / 100) * 100, currency);
  return estimated ? `≈ ${m}` : m;
}

/** "12.50" → 1250. Null when it isn't a sensible amount. */
export function parseAmount(text: string): number | null {
  const clean = text.replace(/[^\d.,]/g, '').replace(/,/g, '');
  if (!clean) return 0;
  const n = Number(clean);
  if (!Number.isFinite(n) || n < 0 || n > 1_000_000) return null;
  return Math.round(n * 100);
}

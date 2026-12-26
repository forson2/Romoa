import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from '../../src/Gradient';
import { router, useFocusEffect } from 'expo-router';
import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Keyboard, RefreshControl, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { api, errorMessage } from '../../src/api';
import { useAuth } from '../../src/auth';
import { STATUS, hhmm, money, needInfo, shortDate } from '../../src/format';
import { SPOT, type SpotKind, daysUntil, shadowSoft } from '../../src/kit';
import { costLabel, dayCost, dayTitle, parseAmount, tripTotal } from '../../src/plan';
import { CURRENCY_NAMES, useRates } from '../../src/currency';
import { arrivedText, hereLink, textContacts } from '../../src/safety';
import { checklist, tripLabel, useTrips } from '../../src/trips';
import type { CheckKey, PlaceKind, PlanItem, TripDetail } from '../../src/types';
import { C, Chip, ErrorState, FadeIn, PressableScale, Skeleton, T, haptic, smooth, useToast } from '../../src/ui';
import { useAsync } from '../../src/useAsync';
import { dialog } from '../../src/dialog';

type Pane = 'plans' | 'bookings' | 'safety' | 'settings';
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const BUDGET: Record<string, string> = { low: 'Budget', mid: 'Mid-range', high: 'Luxury' };
const INTEREST_LABEL: Record<string, string> = { beach: 'Beaches', nature: 'Nature', adventure: 'Adventure', culture: 'Culture', night: 'Nightlife', spa: 'Spa' };

function maskEmail(e: string): string {
  const [name, domain] = e.split('@');
  return `${name.slice(0, Math.min(5, Math.max(1, name.length - 2)))}•••@${domain}`;
}

const dotFor = (k: PlanItem['kind']) => SPOT[(k === 'own' ? 'own' : k) as SpotKind]?.color ?? C.ink;

// ---------- the trip planner ----------

function Step({ n, color, last, children }: { n: string; color: string; last?: boolean; children: ReactNode }) {
  return (
    <View style={{ flexDirection: 'row', gap: 12 }}>
      <View style={{ width: 28, alignItems: 'center' }}>
        <View style={[styles.stepDot, { backgroundColor: color }]}>
          <T size={12} weight="700" color={C.white}>
            {n}
          </T>
        </View>
        {last ? null : <View style={styles.stepLine} />}
      </View>
      <View style={{ flex: 1, paddingBottom: last ? 0 : 22, gap: 10 }}>{children}</View>
    </View>
  );
}

function ItemRow({ trip, item, editing, onEdit }: { trip: TripDetail; item: PlanItem; editing: boolean; onEdit: () => void }) {
  const { run } = useTrips();
  const toast = useToast();
  const [time, setTime] = useState(hhmm(item.at));
  const [title, setTitle] = useState(item.title);
  const [cost, setCost] = useState(item.cost_cents ? String(item.cost_cents / 100) : '');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (editing) {
      setTime(hhmm(item.at));
      setTitle(item.title);
      setCost(item.cost_cents ? String(item.cost_cents / 100) : '');
    }
  }, [editing, item.at, item.title, item.cost_cents]);

  const save = async () => {
    if (!TIME.test(time)) {
      haptic.error();
      toast('Use a time like 09:30.', 'error');
      return;
    }
    if (!title.trim()) return;
    const cents = parseAmount(cost);
    if (cents == null) {
      haptic.error();
      toast('Type the cost as a number, like 25 or 12.50.', 'error');
      return;
    }
    setBusy(true);
    try {
      const changed = cents !== item.cost_cents;
      await run((id) => api.updatePlanItem(id, item.id, { at: time, title: title.trim(), ...(changed ? { cost_cents: cents } : {}) }));
      haptic.success();
      Keyboard.dismiss();
      onEdit();
    } catch (e) {
      toast(errorMessage(e), 'error');
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    setBusy(true);
    try {
      await run((id) => api.deletePlanItem(id, item.id));
      haptic.firm();
      toast(`Removed “${item.title}”`, 'info');
    } catch (e) {
      toast(errorMessage(e), 'error');
    } finally {
      setBusy(false);
    }
  };

  const onMap = () => {
    if (item.place_id) router.navigate({ pathname: '/map', params: { dest: trip.destination.slug, focus: `place:${item.place_id}` } });
    else if (item.business_id) router.navigate({ pathname: '/map', params: { dest: trip.destination.slug, focus: `${item.kind === 'stay' ? 'stay' : 'service'}:${item.business_id}` } });
    else router.navigate({ pathname: '/map', params: { dest: trip.destination.slug } });
  };

  return (
    <View style={[styles.item, editing ? { borderColor: '#93C5FD' } : null]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <View style={[styles.kindDot, { backgroundColor: dotFor(item.kind) }]} />
        <T size={13} weight="700" color={C.primary} style={{ width: 44 }}>
          {hhmm(item.at)}
        </T>
        <View style={{ flex: 1 }}>
          <T size={14} weight="700" lines={2}>
            {item.title}
          </T>
          {item.note || item.cost_cents ? (
            <T size={12} color={C.muted} lines={2}>
              {[item.note, item.cost_cents ? costLabel(item.cost_cents, trip.currency, !!item.cost_estimated) : null].filter(Boolean).join(' · ')}
            </T>
          ) : null}
        </View>
        <PressableScale
          haptic="select"
          onPress={() => {
            smooth();
            onEdit();
          }}
          accessibilityLabel={editing ? 'Close editing' : `Edit ${item.title}`}
          style={styles.pencil}
        >
          <Ionicons name={editing ? 'close' : 'pencil'} size={14} color={C.muted} />
        </PressableScale>
      </View>
      {editing ? (
        <View style={{ gap: 8, marginTop: 10 }}>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <TextInput value={time} onChangeText={setTime} placeholder="09:30" maxLength={5} keyboardType="numbers-and-punctuation" accessibilityLabel="Time" style={[styles.input, { width: 82 }]} />
            <TextInput value={title} onChangeText={setTitle} maxLength={120} accessibilityLabel="Activity" style={[styles.input, { flex: 1 }]} />
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <T size={13} weight="600" color={C.muted} style={{ width: 82 }}>
              Cost ({trip.currency})
            </T>
            <TextInput
              value={cost}
              onChangeText={setCost}
              placeholder="0"
              placeholderTextColor={C.faint}
              keyboardType="decimal-pad"
              maxLength={10}
              accessibilityLabel={`Cost in ${trip.currency}`}
              style={[styles.input, { flex: 1 }]}
            />
          </View>
          {item.cost_estimated && item.cost_cents ? (
            <T size={12} color={C.faint}>
              Romoa estimated this. Type what you expect to pay and it counts instead.
            </T>
          ) : null}
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <PressableScale outerStyle={{ flex: 1 }} onPress={save} disabled={busy} haptic="firm" style={[styles.smallBtn, { backgroundColor: C.primary, borderColor: C.primary }]}>
              <T size={13} weight="700" color={C.white}>
                Save
              </T>
            </PressableScale>
            <PressableScale outerStyle={{ flex: 1 }} onPress={onMap} style={styles.smallBtn}>
              <T size={13} weight="700">
                Map
              </T>
            </PressableScale>
            <PressableScale outerStyle={{ flex: 1 }} onPress={remove} disabled={busy} style={[styles.smallBtn, { borderColor: '#FECACA' }]}>
              <T size={13} weight="700" color={C.redDark}>
                Remove
              </T>
            </PressableScale>
          </View>
        </View>
      ) : null}
    </View>
  );
}

function DayBlock({ trip, day, last }: { trip: TripDetail; day: number; last: boolean }) {
  const { run } = useTrips();
  const toast = useToast();
  const items = trip.items.filter((i) => i.day === day);
  const [editId, setEditId] = useState<number | null>(null);
  const [adding, setAdding] = useState(false);
  const [time, setTime] = useState('16:00');
  const [title, setTitle] = useState('');

  const places = useAsync(() => (adding ? api.places(trip.destination.slug) : Promise.resolve([])), [adding, trip.destination.slug]);
  const ideas = (places.data ?? []).filter((p) => !trip.items.some((i) => i.place_id === p.id)).slice(0, 4);

  const add = async (body: { at: string; title: string; note?: string; place_id?: number; kind?: PlaceKind | 'own' }) => {
    try {
      await run((id) => api.addPlanItem(id, { day, ...body }));
      haptic.success();
      toast(`Added to ${dayTitle(trip, day)}`);
    } catch (e) {
      toast(errorMessage(e), 'error');
    }
  };

  const addOwn = async () => {
    if (!TIME.test(time)) {
      haptic.error();
      toast('Use a time like 16:00.', 'error');
      return;
    }
    if (!title.trim()) return;
    await add({ at: time, title: title.trim(), kind: 'own' });
    setTitle('');
    Keyboard.dismiss();
  };

  const isLastDay = day === trip.day_count - 1;
  const cost = dayCost(trip, day);
  const sub = items.length ? `${items.length} ${items.length === 1 ? 'thing' : 'things'} planned` : day === 0 ? 'Arrival day' : isLastDay ? 'Going home' : 'Free day';

  return (
    <Step n={String(day + 2)} color={C.primary} last={last}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 8 }}>
        <View style={{ flex: 1 }}>
          <T size={16} weight="700">
            {dayTitle(trip, day)}
            {day === 0 ? ' · Arrival' : isLastDay && trip.day_count > 1 ? ' · Last day' : ''}
          </T>
          <T size={13} color={C.muted}>
            {sub}
          </T>
        </View>
        {cost.cents ? (
          <T size={14} weight="700" color={C.primary}>
            {costLabel(cost.cents, trip.currency, cost.estimated)}
          </T>
        ) : null}
      </View>
      {items.map((it) => (
        <ItemRow key={it.id} trip={trip} item={it} editing={editId === it.id} onEdit={() => setEditId(editId === it.id ? null : it.id)} />
      ))}
      <PressableScale
        haptic="select"
        onPress={() => {
          smooth();
          setAdding(!adding);
        }}
        style={styles.addRow}
      >
        <T size={14} weight="700" color={C.primary}>
          {adding ? 'Close' : `+ Add to Day ${day + 1}`}
        </T>
      </PressableScale>
      {adding ? (
        <View style={styles.addPanel}>
          <T size={13} weight="700" color={C.muted}>
            Places and things to do
          </T>
          {places.loading ? <Skeleton style={{ height: 50, borderRadius: 14 }} /> : null}
          {ideas.map((p) => (
            <PressableScale
              key={p.id}
              haptic="firm"
              onPress={() => add({ at: p.kind === 'photo' ? '17:45' : p.kind === 'quiet' ? '16:00' : '10:00', title: p.name, note: [p.note, p.best_time ? `best ${p.best_time}` : null].filter(Boolean).join(' · '), place_id: p.id })}
              style={styles.idea}
            >
              <View style={[styles.kindDot, { backgroundColor: SPOT[p.kind].color, width: 10, height: 10 }]} />
              <View style={{ flex: 1 }}>
                <T size={14} weight="700" lines={1}>
                  {p.name}
                </T>
                <T size={12} color={C.muted} lines={1}>
                  {p.best_time ? `Best ${p.best_time}` : p.note}
                </T>
              </View>
              <T size={13} weight="700" color={C.primary}>
                + Add
              </T>
            </PressableScale>
          ))}
          <PressableScale onPress={() => router.navigate({ pathname: '/book', params: { dest: trip.destination.slug, focus: 'services' } })} style={styles.idea}>
            <Ionicons name="sparkles" size={16} color="#6D28D9" />
            <T size={14} weight="700" style={{ flex: 1 }}>
              Book a service for this day
            </T>
            <Ionicons name="chevron-forward" size={16} color={C.slate} />
          </PressableScale>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <TextInput value={time} onChangeText={setTime} maxLength={5} keyboardType="numbers-and-punctuation" accessibilityLabel="Your activity time" style={[styles.input, { width: 76 }]} />
            <TextInput
              value={title}
              onChangeText={setTitle}
              placeholder="Your own activity"
              placeholderTextColor={C.faint}
              maxLength={120}
              accessibilityLabel="Your activity"
              returnKeyType="done"
              onSubmitEditing={addOwn}
              style={[styles.input, { flex: 1 }]}
            />
            <PressableScale onPress={addOwn} haptic="firm" disabled={!title.trim()} style={[styles.smallBtn, { backgroundColor: C.ink, borderColor: C.ink, paddingHorizontal: 14 }]}>
              <T size={13} weight="700" color={C.white}>
                Add
              </T>
            </PressableScale>
          </View>
        </View>
      ) : null}
    </Step>
  );
}

/** What the trip will roughly cost. Romoa's estimates show ≈; "Other costs" is yours to set. */
function TripCost({ trip }: { trip: TripDetail }) {
  const { run } = useTrips();
  const toast = useToast();
  const [editing, setEditing] = useState(false);
  const [other, setOther] = useState('');
  const [busy, setBusy] = useState(false);
  const total = tripTotal(trip);
  const stayEstimate = trip.stay_estimate_cents ?? 0;
  const plansEstimated = trip.items.some((i) => i.cost_estimated && i.cost_cents > 0);
  const otherCents = trip.other_cents ?? 0;

  const save = async () => {
    const cents = parseAmount(other);
    if (cents == null) {
      haptic.error();
      toast('Type the amount as a number, like 450.', 'error');
      return;
    }
    setBusy(true);
    try {
      await run((id) => api.updateTrip(id, { other_cents: cents }));
      haptic.success();
      Keyboard.dismiss();
      setEditing(false);
    } catch (e) {
      toast(errorMessage(e), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={styles.cost}>
      <T size={12} weight="700" color={C.faint} style={{ letterSpacing: 0.6 }}>
        TRIP COST
      </T>
      <View style={styles.between}>
        <T color={C.muted} style={{ flex: 1 }}>
          {trip.stay_cents ? 'Stay (booked)' : 'Stay · typical here, not booked yet'}
        </T>
        <T weight="700">{trip.stay_cents ? money(trip.stay_cents, trip.currency) : costLabel(stayEstimate, trip.currency, stayEstimate > 0)}</T>
      </View>
      <View style={styles.between}>
        <T color={C.muted} style={{ flex: 1 }}>
          Activities and food in your days
        </T>
        <T weight="700">{costLabel(trip.services_cents, trip.currency, plansEstimated)}</T>
      </View>
      {editing ? (
        <View style={{ gap: 8 }}>
          <T size={13} color={C.muted}>
            Other costs: flights, transport, shopping ({trip.currency})
          </T>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <TextInput
              value={other}
              onChangeText={setOther}
              placeholder="0"
              placeholderTextColor={C.faint}
              keyboardType="decimal-pad"
              maxLength={10}
              autoFocus
              accessibilityLabel={`Other costs in ${trip.currency}`}
              onSubmitEditing={save}
              style={[styles.input, { flex: 1 }]}
            />
            <PressableScale onPress={save} disabled={busy} haptic="firm" style={[styles.smallBtn, { backgroundColor: C.primary, borderColor: C.primary, paddingHorizontal: 16 }]}>
              <T size={13} weight="700" color={C.white}>
                Save
              </T>
            </PressableScale>
          </View>
        </View>
      ) : (
        <PressableScale
          onPress={() => {
            smooth();
            setOther(otherCents ? String(otherCents / 100) : '');
            setEditing(true);
          }}
          accessibilityRole="button"
          accessibilityLabel="Edit other costs"
          style={styles.between}
        >
          <T color={C.muted} style={{ flex: 1 }}>
            Other costs (flights, transport…)
          </T>
          <T weight="700" color={otherCents ? C.ink : C.primary}>
            {otherCents ? money(otherCents, trip.currency) : '+ Add'}
          </T>
          {otherCents ? <Ionicons name="pencil" size={13} color={C.muted} style={{ marginLeft: 6 }} /> : null}
        </PressableScale>
      )}
      <View style={styles.rule} />
      <View style={styles.between}>
        <T size={16} weight="700">
          Total so far
        </T>
        <T size={16} weight="700" color={C.primary}>
          {costLabel(total.cents, trip.currency, total.estimated)}
        </T>
      </View>
      {total.estimated ? (
        <T size={12} color={C.faint}>
          ≈ is Romoa's estimate from local prices. Tap the pencil on any activity to put in your own amount.
        </T>
      ) : null}
    </View>
  );
}

function PlanForMeCard() {
  return (
    <PressableScale haptic="firm" onPress={() => router.push('/plan-for-me')} scaleTo={0.98} accessibilityRole="button" style={styles.magic}>
      <View style={{ flex: 1, gap: 2 }}>
        <T size={12} weight="700" color="#7A4B00" style={{ letterSpacing: 1.4 }}>
          PLAN FOR ME
        </T>
        <T size={16} weight="800">
          Let Romoa plan the whole trip
        </T>
        <T size={13} color="#33415C">
          Pick your days and what you like, then edit anything.
        </T>
      </View>
      <View style={styles.magicIcon}>
        <Ionicons name="arrow-forward" size={20} color={C.white} />
      </View>
    </PressableScale>
  );
}

function Planner() {
  const { ready, trips, current, loadingCurrent, choose, run, apply, remove, error, refresh } = useTrips();
  const { user } = useAuth();
  const toast = useToast();
  const [hotelOpen, setHotelOpen] = useState(false);
  const [paying, setPaying] = useState(false);
  const bar = useRef(new Animated.Value(0)).current;

  const trip = current;
  const live = (trip?.bookings ?? []).filter((b) => !['cancelled', 'refunded', 'expired'].includes(b.status));
  const stay = live[0] ?? null;
  const paid = live.some((b) => ['held', 'checked_in', 'completed'].includes(b.status));

  const checks = useMemo(() => (trip ? checklist(trip, !!user?.needs.includes('kids')) : []), [trip, user?.needs]);
  const done = checks.filter((c) => c.on).length;
  const pct = checks.length ? Math.round((done / checks.length) * 100) : 0;

  useEffect(() => {
    Animated.timing(bar, { toValue: pct, duration: 500, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start();
  }, [pct, bar]);

  if (!ready) return <Skeleton style={{ height: 220, marginHorizontal: 24, borderRadius: 22 }} />;
  if (error && !trips.length) return <ErrorState message={error.message} onRetry={refresh} />;
  if (!trips.length) {
    return (
      <FadeIn style={{ paddingHorizontal: 24, gap: 14 }}>
        <PlanForMeCard />
        <PressableScale haptic="firm" onPress={() => router.push('/trip/new')} style={styles.emptyTrip}>
          <View style={styles.emptyIcon}>
            <Ionicons name="airplane" size={26} color={C.primary} />
          </View>
          <T size={17} weight="700">
            Plan your first trip
          </T>
          <T size={14} color={C.muted} style={{ textAlign: 'center' }}>
            Pick a place and dates. Then add stays, services, photo spots and your own plans to each day.
          </T>
          <View style={styles.emptyBtn}>
            <T size={15} weight="700" color={C.white}>
              + New trip
            </T>
          </View>
        </PressableScale>
      </FadeIn>
    );
  }

  const toggleCheck = async (key: CheckKey, on: boolean) => {
    if (!trip) return;
    if (key === 'paid') {
      if (stay) router.push(`/booking/${stay.id}`);
      else router.navigate({ pathname: '/book', params: { dest: trip.destination.slug } });
      return;
    }
    haptic.select();
    const before = trip;
    const next = on ? trip.checks.filter((c) => c !== key) : [...trip.checks, key];
    apply({ ...trip, checks: next }); // tick at once; the server catches up
    try {
      await run((id) => api.updateTrip(id, { checks: next.filter((c) => c !== 'paid') }));
    } catch (e) {
      apply(before);
      toast(errorMessage(e), 'error');
    }
  };

  const payStay = async () => {
    if (!stay) return;
    setPaying(true);
    try {
      await api.payTest(stay.id);
      haptic.success();
      toast('Paid. Your room is held for you.');
      if (trip) choose(trip.id);
    } catch (e) {
      toast(errorMessage(e), 'error');
    } finally {
      setPaying(false);
    }
  };

  const confirmDelete = () => {
    if (!trip) return;
    dialog(`Delete your ${trip.destination.name} trip?`, 'Your day plans for this trip will be deleted. Bookings stay as they are.', [
      { text: 'Keep it', style: 'cancel' },
      {
        text: 'Delete trip',
        style: 'destructive',
        onPress: async () => {
          try {
            await remove(trip.id);
            haptic.firm();
            toast('Trip deleted', 'info');
          } catch (e) {
            toast(errorMessage(e), 'error');
          }
        },
      },
    ]);
  };

  const ended = !!trip?.end_date && daysUntil(trip.end_date) < 0;

  return (
    <View style={{ gap: 18 }}>
      <View style={{ paddingHorizontal: 24 }}>
        <PlanForMeCard />
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: 24 }}>
        <PressableScale haptic="firm" onPress={() => router.push('/trip/new')} style={styles.newTrip}>
          <T size={14} weight="700" color={C.primary}>
            + New trip
          </T>
        </PressableScale>
        {trips.map((t) => (
          <Chip
            key={t.id}
            label={tripLabel(t)}
            on={trip?.id === t.id}
            tone="blue"
            onPress={() => {
              smooth();
              choose(t.id);
            }}
          />
        ))}
      </ScrollView>

      {!trip || (loadingCurrent && !trip) ? (
        <Skeleton style={{ height: 300, marginHorizontal: 24, borderRadius: 22 }} />
      ) : (
        <FadeIn key={trip.id} style={{ paddingHorizontal: 24, gap: 18 }}>
          <View style={{ gap: 8 }}>
            <View style={styles.between}>
              <View style={{ flex: 1 }}>
                <T size={18} weight="700">
                  Your journey
                </T>
                <T size={13} color={C.muted}>
                  {trip.start_date && trip.end_date ? `${shortDate(trip.start_date)} – ${shortDate(trip.end_date)}` : `${trip.day_count} days · no dates yet`} · {trip.adults}{' '}
                  {trip.adults === 1 ? 'adult' : 'adults'}
                  {trip.kids ? `, ${trip.kids} ${trip.kids === 1 ? 'kid' : 'kids'}` : ''}
                </T>
              </View>
              <T size={13} weight="700" color={C.primary}>
                Trip ready: {pct}%
              </T>
            </View>
            <View style={styles.track}>
              <Animated.View style={[styles.fill, { width: bar.interpolate({ inputRange: [0, 100], outputRange: ['0%', '100%'] }) }]} />
            </View>
            <View style={styles.costPill}>
              <Ionicons name="wallet-outline" size={16} color={C.primary} />
              <T size={13} color={C.body} style={{ flex: 1 }}>
                Trip cost so far
              </T>
              <T size={15} weight="700" color={C.primary}>
                {costLabel(tripTotal(trip).cents, trip.currency, tripTotal(trip).estimated)}
              </T>
            </View>
          </View>

          {/* Pick a day, say what you want, Romoa fills it. */}

          <View>
            <Step n="1" color="#F59E0B">
              <View>
                <T size={16} weight="700">
                  Before you go
                </T>
                <T size={13} color={C.muted}>
                  Pay for your stay and tick off your checklist
                </T>
              </View>
              {stay ? (
                <View style={[styles.stayCard, { borderColor: paid ? '#86EFAC' : '#FCD34D' }]}>
                  <View style={[styles.banner, { backgroundColor: paid ? '#DCFCE7' : C.amberSoft }]}>
                    <Ionicons name={paid ? 'checkmark-circle' : 'time'} size={16} color={paid ? '#15803D' : C.amberInk} />
                    <T size={13} weight="700" color={paid ? '#15803D' : C.amberInk}>
                      {paid ? 'Paid · your room is held' : `${STATUS[stay.status].label} · pay to keep your room`}
                    </T>
                  </View>
                  <View style={{ padding: 12, gap: 10 }}>
                    <PressableScale onPress={() => router.push(`/booking/${stay.id}`)} style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
                      <LinearGradient colors={['#BAE6FD', '#0EA5E9']} style={styles.stayTile}>
                        <Ionicons name="bed" size={20} color={C.white} />
                      </LinearGradient>
                      <View style={{ flex: 1 }}>
                        <T size={15} weight="700">
                          {stay.business_name}
                        </T>
                        <T size={12} color={C.muted}>
                          {stay.nights} {stay.nights === 1 ? 'night' : 'nights'} × {money(stay.room_price_cents, stay.currency)}
                          {stay.extras_cents ? ` + extras ${money(stay.extras_cents, stay.currency)}` : ''} · {money(stay.total_cents, stay.currency)}
                        </T>
                      </View>
                      <Ionicons name="chevron-forward" size={16} color={C.slate} />
                    </PressableScale>
                    {!paid && stay.status === 'pending_payment' ? (
                      <PressableScale haptic="firm" onPress={payStay} disabled={paying} style={styles.pay}>
                        <Ionicons name="lock-closed" size={15} color={C.white} />
                        <T size={14} weight="700" color={C.white}>
                          {paying ? 'Paying…' : `Pay ${money(stay.total_cents, stay.currency)} (test mode)`}
                        </T>
                      </PressableScale>
                    ) : null}
                    <PressableScale
                      haptic="select"
                      onPress={() => {
                        smooth();
                        setHotelOpen(!hotelOpen);
                      }}
                    >
                      <T size={13} weight="700" color={C.primary}>
                        {hotelOpen ? 'Hide stay details' : 'Stay details'}
                      </T>
                    </PressableScale>
                    {hotelOpen ? (
                      <View style={{ gap: 8 }}>
                        <T size={12} color="#334155">
                          {shortDate(stay.check_in)} → {shortDate(stay.check_out)} · {stay.room_name} · ref {stay.ref}
                        </T>
                        <PressableScale
                          onPress={() => router.navigate({ pathname: '/map', params: { dest: trip.destination.slug, focus: `stay:${stay.business_id}` } })}
                          style={[styles.smallBtn, { backgroundColor: C.soft, borderColor: C.soft }]}
                        >
                          <T size={13} weight="700" color={C.primary}>
                            See on map
                          </T>
                        </PressableScale>
                      </View>
                    ) : null}
                  </View>
                </View>
              ) : (
                <PressableScale onPress={() => router.navigate({ pathname: '/book', params: { dest: trip.destination.slug } })} style={styles.noStay}>
                  <T size={14} weight="700" color="#1E3A8A">
                    No stay booked for this trip yet
                  </T>
                  <T size={13} color={C.primary}>
                    Find one in Book →
                  </T>
                </PressableScale>
              )}
              <View style={styles.checklist}>
                <T size={13} weight="700" style={{ paddingTop: 8, paddingBottom: 4 }}>
                  Checklist · {done} of {checks.length}
                </T>
                {checks.map((c) => (
                  <PressableScale
                    key={c.key}
                    haptic={false}
                    onPress={() => toggleCheck(c.key, c.on)}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: c.on }}
                    style={styles.check}
                  >
                    <View style={[styles.box, c.on ? styles.boxOn : null]}>{c.on ? <Ionicons name="checkmark" size={14} color={C.white} /> : null}</View>
                    <T size={14} color={c.on ? C.faint : C.ink} style={{ flex: 1, textDecorationLine: c.on ? 'line-through' : 'none' }}>
                      {c.label}
                    </T>
                  </PressableScale>
                ))}
              </View>
            </Step>

            {Array.from({ length: trip.day_count }, (_, d) => (
              <DayBlock key={`${trip.id}-${d}`} trip={trip} day={d} last={d === trip.day_count - 1 && !ended} />
            ))}

            {ended ? (
              <Step n="✓" color={C.green} last>
                <View>
                  <T size={16} weight="700">
                    After your trip
                  </T>
                  <T size={13} color={C.muted}>
                    Review your stay and services to help the next traveller
                  </T>
                </View>
                {stay ? (
                  <PressableScale onPress={() => router.push(`/stay/${stay.business_id}`)} style={[styles.smallBtn, { alignSelf: 'flex-start', paddingHorizontal: 16 }]}>
                    <T size={13} weight="700">
                      Write a review
                    </T>
                  </PressableScale>
                ) : null}
              </Step>
            ) : null}
          </View>

          <TripCost trip={trip} />

          <PressableScale onPress={() => router.push({ pathname: '/memories', params: { trip: trip.id } })} scaleTo={0.98} style={styles.memories}>
            <LinearGradient colors={['#FDBA74', '#F472B6', '#7C3AED']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.memoriesArt}>
              <Ionicons name="images" size={22} color={C.white} />
            </LinearGradient>
            <View style={{ flex: 1 }}>
              <T size={15} weight="700">
                Memories
              </T>
              <T size={13} color={C.muted}>
                Photos and stories from each day of this trip
              </T>
            </View>
            <Ionicons name="chevron-forward" size={18} color={C.slate} />
          </PressableScale>

          <PressableScale onPress={confirmDelete} style={{ alignSelf: 'center', padding: 10 }}>
            <T size={13} weight="700" color={C.redDark}>
              Delete this trip
            </T>
          </PressableScale>
        </FadeIn>
      )}
    </View>
  );
}

// ---------- the other tabs ----------

function Bookings() {
  const { user } = useAuth();
  const list = useAsync(() => api.bookings(), [user?.id]);
  useFocusEffect(
    useCallback(() => {
      list.reload(true);
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []),
  );
  if (list.loading) return <Skeleton style={{ height: 160, marginHorizontal: 24, borderRadius: 22 }} />;
  if (list.error) return <ErrorState message={list.error.message} onRetry={() => list.reload()} />;
  const items = list.data ?? [];
  return (
    <View style={{ paddingHorizontal: 24, gap: 10 }}>
      {items.length === 0 ? (
        <View style={styles.paneCard}>
          <T size={15} weight="700">
            No bookings yet
          </T>
          <T size={13} color={C.muted}>
            Stays you book show up here with their payment status.
          </T>
          <PressableScale onPress={() => router.navigate('/book')} style={[styles.smallBtn, { alignSelf: 'flex-start', paddingHorizontal: 16 }]}>
            <T size={13} weight="700" color={C.primary}>
              Find a stay
            </T>
          </PressableScale>
        </View>
      ) : (
        items.map((b, i) => {
          const s = STATUS[b.status];
          return (
            <FadeIn key={b.id} index={i}>
              <PressableScale onPress={() => router.push(`/booking/${b.id}`)} style={[styles.booking, shadowSoft]}>
                <LinearGradient colors={['#BAE6FD', '#0EA5E9']} style={styles.stayTile}>
                  <Ionicons name="bed" size={20} color={C.white} />
                </LinearGradient>
                <View style={{ flex: 1, gap: 2 }}>
                  <T size={15} weight="700" lines={1}>
                    {b.business_name}
                  </T>
                  <T size={12} color={C.muted}>
                    {shortDate(b.check_in)} → {shortDate(b.check_out)} · {money(b.total_cents, b.currency)}
                  </T>
                  <View style={[styles.status, { backgroundColor: s.bg }]}>
                    <T size={11} weight="700" color={s.fg}>
                      {s.label}
                    </T>
                  </View>
                </View>
                {b.status === 'pending_payment' ? (
                  <View style={styles.payTag}>
                    <T size={12} weight="700" color={C.white}>
                      Pay
                    </T>
                  </View>
                ) : (
                  <Ionicons name="chevron-forward" size={18} color={C.slate} />
                )}
              </PressableScale>
            </FadeIn>
          );
        })
      )}
      <T size={12} color={C.faint} style={{ textAlign: 'center' }}>
        Payments are in test mode until Romoa’s payment partner is live.
      </T>
    </View>
  );
}

function Safety() {
  const { current } = useTrips();
  const { user } = useAuth();
  const contacts = user?.safety_contacts ?? [];
  const arrived = async () => {
    const link = await hereLink();
    await textContacts(contacts, arrivedText(user?.full_name.split(' ')[0] ?? 'I', current?.destination.name ?? null, link));
    haptic.success();
  };
  const dest = useAsync(() => (current ? api.destination(current.destination.slug) : Promise.resolve(null)), [current?.destination.slug]);
  return (
    <View style={{ paddingHorizontal: 24, gap: 10 }}>
      <PressableScale onPress={() => router.push({ pathname: '/safety', params: current ? { place: current.destination.slug } : {} })} style={styles.sosCard}>
        <View style={styles.sosBadge}>
          <T size={14} weight="800" color={C.white}>
            SOS
          </T>
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <T size={15} weight="800" color="#7F1D1D">
            Safety setup · {contacts.length ? 3 : 2} of 3
          </T>
          <T size={12} color="#991B1B">
            Hold SOS 3s · Local numbers · {contacts.length ? `${contacts.length} emergency ${contacts.length === 1 ? 'contact' : 'contacts'}` : 'Emergency contact missing'}
          </T>
        </View>
      </PressableScale>
      {!contacts.length ? (
        <PressableScale onPress={() => router.push({ pathname: '/safety', params: current ? { place: current.destination.slug } : {} })} accessibilityRole="button" style={styles.sosAdd}>
          <T size={14} weight="800" color={C.white}>
            Add emergency contact
          </T>
        </PressableScale>
      ) : null}
      {dest.data ? (
        <View style={styles.paneCard}>
          <T size={15} weight="700">
            Emergency numbers in {dest.data.name}
          </T>
          {dest.data.emergency.map((e) => (
            <View key={e.label} style={styles.between}>
              <T color={C.muted}>{e.label}</T>
              <T weight="700">{e.number}</T>
            </View>
          ))}
        </View>
      ) : null}
      <View style={styles.paneCard}>
        <T size={15} weight="700">
          Emergency contacts
        </T>
        <T size={13} color={C.muted}>
          {contacts.length
            ? contacts.map((c) => c.name).join(', ')
            : 'Add people SOS can text with your location, and tell them when you arrive.'}
        </T>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <PressableScale
            outerStyle={{ flex: 1 }}
            onPress={() => router.push({ pathname: '/safety', params: current ? { place: current.destination.slug } : {} })}
            style={styles.safetyBtn}
          >
            <T size={14} weight="700">
              {contacts.length ? 'Edit contacts' : 'Add contacts'}
            </T>
          </PressableScale>
          {contacts.length ? (
            <PressableScale outerStyle={{ flex: 1 }} onPress={arrived} style={[styles.safetyBtn, { backgroundColor: C.ink, borderColor: C.ink }]}>
              <T size={14} weight="700" color={C.white}>
                I arrived safely
              </T>
            </PressableScale>
          ) : null}
        </View>
      </View>
    </View>
  );
}

function Settings() {
  const { user, signOut, updateProfile } = useAuth();
  const toast = useToast();
  const notify = useAsync(() => api.notifySettings(), []);
  const rates = useRates();
  const [picking, setPicking] = useState(false);
  const currency = user?.prefs?.currency ?? null;
  const soon = (what: string) => toast(`${what} is coming soon.`, 'info');

  const setReminders = async (on: boolean) => {
    if (!notify.data) return;
    const next = { ...notify.data, trip: on };
    notify.setData(next);
    haptic.select();
    try {
      notify.setData(await api.setNotifySettings(next));
      toast(on ? 'Trip reminders on' : 'Trip reminders off', 'ok');
    } catch (e) {
      notify.setData({ ...next, trip: !on });
      toast(errorMessage(e), 'error');
    }
  };

  const setCurrency = async (code: string | null) => {
    setPicking(false);
    try {
      await updateProfile({ prefs: { ...(user?.prefs ?? {}), currency: code } });
      haptic.select();
      toast(code ? `Prices will also show in ${code}` : 'Prices show in the place’s own money only', 'ok');
    } catch (e) {
      toast(errorMessage(e), 'error');
    }
  };

  const codes = Object.keys(rates?.usd_per ?? {}).sort((a, b) => (a === 'USD' ? -1 : b === 'USD' ? 1 : a.localeCompare(b)));
  const rows: { label: string; sub?: string; value?: string; onPress: () => void; danger?: boolean; toggle?: boolean | null }[] = [
    { label: 'Travel style & budget', value: 'Edit', onPress: () => router.push('/needs') },
    { label: 'Help & complaints', value: 'Tell us', onPress: () => router.push('/help' as never) },
    {
      label: 'Trip reminders',
      sub: 'Before your trip, on travel days, and to rate places',
      toggle: notify.data ? notify.data.trip : null,
      onPress: () => notify.data && setReminders(!notify.data.trip),
    },
    { label: 'All notifications', value: 'Choose', onPress: () => router.push('/notifications') },
    {
      label: 'Show prices also in',
      sub: currency ? CURRENCY_NAMES[currency] ?? currency : 'Off: only the place’s own money',
      value: currency ?? 'Off',
      onPress: () => setPicking((v) => !v),
    },
    { label: 'Language', value: 'English', onPress: () => soon('More languages') },
    {
      label: 'Log out',
      danger: true,
      onPress: () =>
        dialog(
          'Log out?',
          'Your trips, plans and bookings stay saved. Log back in any time to see them.',
          [
            { text: 'Stay', style: 'cancel' },
            { text: 'Log out', style: 'destructive', onPress: () => signOut() },
          ],
          'log-out-outline',
        ),
    },
  ];
  return (
    <View style={[styles.paneCard, { marginHorizontal: 24, paddingVertical: 4 }]}>
      {rows.map((r, i) => (
        <View key={r.label}>
          <PressableScale
            onPress={r.onPress}
            accessibilityRole={r.toggle != null ? 'switch' : 'button'}
            accessibilityState={r.toggle != null ? { checked: r.toggle } : undefined}
            style={[styles.setting, i < rows.length - 1 ? styles.settingLine : null]}
          >
            <View style={{ flex: 1, gap: 2 }}>
              <T size={15} weight="600" color={r.danger ? C.redDark : C.ink}>
                {r.label}
              </T>
              {r.sub ? (
                <T size={12} color={C.muted}>
                  {r.sub}
                </T>
              ) : null}
            </View>
            {r.toggle !== undefined ? (
              <View style={[styles.switch, r.toggle ? styles.switchOn : null, r.toggle === null ? { opacity: 0.4 } : null]}>
                <View style={[styles.knob, r.toggle ? { alignSelf: 'flex-end' } : null]} />
              </View>
            ) : r.value ? (
              <T size={14} color={C.muted}>
                {r.value}
              </T>
            ) : null}
          </PressableScale>
          {r.label === 'Show prices also in' && picking ? (
            <View style={styles.currencies}>
              <Chip small label="Off" on={!currency} onPress={() => setCurrency(null)} />
              {codes.map((c) => (
                <Chip small key={c} label={c} on={currency === c} onPress={() => setCurrency(c)} />
              ))}
              <T size={11} color={C.faint} style={{ width: '100%', marginTop: 4 }}>
                A guide using rates from {rates?.as_of ?? 'today'}. You always pay in the place’s own money.
              </T>
            </View>
          ) : null}
        </View>
      ))}
    </View>
  );
}

// ---------- the screen ----------

export default function Profile() {
  const { user } = useAuth();
  const { refresh } = useTrips();
  const insets = useSafeAreaInsets();
  const [pane, setPane] = useState<Pane>('plans');
  const [refreshing, setRefreshing] = useState(false);
  if (!user) return null;
  const first = user.full_name.split(' ')[0] ?? '';
  const style = [...user.needs.map((n) => needInfo(n).label), ...user.interests.map((i) => INTEREST_LABEL[i] ?? i), user.budget ? BUDGET[user.budget] : null].filter(Boolean) as string[];

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: C.page }}
      contentContainerStyle={{ paddingTop: insets.top + 16, paddingBottom: insets.bottom + 130, gap: 20 }}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          tintColor={C.primary}
          onRefresh={async () => {
            setRefreshing(true);
            await refresh();
            setRefreshing(false);
          }}
        />
      }
    >
      <FadeIn style={[styles.head, { paddingHorizontal: 24 }]}>
        <LinearGradient colors={[C.primary, '#38BDF8']} start={{ x: 0.2, y: 0 }} end={{ x: 0.8, y: 1 }} style={styles.avatar}>
          <T size={24} weight="700" color={C.white}>
            {first.slice(0, 1).toUpperCase() || 'R'}
          </T>
        </LinearGradient>
        <View style={{ flex: 1, gap: 1 }}>
          <T size={20} weight="700" lines={1}>
            {user.full_name}
          </T>
          <T size={13} color={C.muted} lines={1}>
            {maskEmail(user.email)}
          </T>
          <PressableScale onPress={() => router.push('/edit-profile')} accessibilityRole="link" style={{ alignSelf: 'flex-start', minHeight: 28, justifyContent: 'center' }}>
            <T size={13} weight="700" color={C.primary}>
              Edit profile
            </T>
          </PressableScale>
        </View>
      </FadeIn>

      <FadeIn index={1} style={styles.tabs}>
        {(
          [
            ['plans', 'Plans', 'calendar-outline'],
            ['bookings', 'Bookings', 'receipt-outline'],
            ['safety', 'Safety', 'shield-outline'],
            ['settings', 'Settings', 'settings-outline'],
          ] as const
        ).map(([k, label, icon]) => {
          const on = pane === k;
          return (
            <PressableScale
              key={k}
              haptic="select"
              onPress={() => {
                smooth(200);
                setPane(k);
              }}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              outerStyle={{ flex: 1 }}
              style={[styles.tab, on && styles.tabOn]}
            >
              <Ionicons name={icon} size={20} color={on ? C.ink : C.slate} />
              <T size={12} weight={on ? '700' : '600'} color={on ? C.ink : C.slate}>
                {label}
              </T>
            </PressableScale>
          );
        })}
      </FadeIn>

      <FadeIn key={pane}>
        {pane === 'plans' ? <Planner /> : pane === 'bookings' ? <Bookings /> : pane === 'safety' ? <Safety /> : <Settings />}
      </FadeIn>

      <FadeIn index={2} style={{ paddingHorizontal: 24, gap: 10 }}>
        <PressableScale onPress={() => router.push('/needs')} scaleTo={0.98} style={styles.fitCard}>
          <View style={styles.between}>
            <T size={15} weight="800" color="#7A4B00">
              Fit For Me
            </T>
            <T size={13} weight="800" color={C.ink}>
              Edit ›
            </T>
          </View>
          <View style={styles.tags}>
            {style.length ? (
              style.map((s) => (
                <View key={s} style={styles.tag}>
                  <T size={12} weight="700" color="#7A4B00">
                    {s}
                  </T>
                </View>
              ))
            ) : (
              <T size={13} color="#7A4B00">
                Tell Romoa what matters to you to see how well each place fits.
              </T>
            )}
          </View>
          <T size={12} color="#7A4B00">
            Used only to score places for you. Never sold.
          </T>
        </PressableScale>
        <PressableScale onPress={() => router.push({ pathname: '/sign-up', params: { type: 'business' } })} scaleTo={0.98} accessibilityRole="button" style={styles.ownCard}>
          <View style={styles.ownIcon}>
            <Ionicons name="storefront-outline" size={20} color={C.white} />
          </View>
          <View style={{ flex: 1, gap: 1 }}>
            <T size={15} weight="800" color={C.white}>
              Own a stay or service?
            </T>
            <T size={12} color="#CBD5E1">
              List it free on Romoa and get booked
            </T>
          </View>
          <T size={14} weight="800" color="#7DD3FC">
            Start ›
          </T>
        </PressableScale>
      </FadeIn>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  sosAdd: { height: 48, borderRadius: 14, backgroundColor: '#DC2626', alignItems: 'center', justifyContent: 'center' },
  ownCard: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 20, backgroundColor: '#0F172A' },
  ownIcon: { width: 40, height: 40, borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.12)', alignItems: 'center', justifyContent: 'center' },
  switch: { width: 46, height: 28, borderRadius: 14, backgroundColor: '#CBD5E1', padding: 3, justifyContent: 'center' },
  switchOn: { backgroundColor: C.primary },
  knob: { width: 22, height: 22, borderRadius: 11, backgroundColor: C.white },
  currencies: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line },
  safetyBtn: { height: 44, borderRadius: 12, borderWidth: 1.5, borderColor: C.line, alignItems: 'center', justifyContent: 'center' },
  planDayBtn: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 20 },
  planDayIcon: { width: 42, height: 42, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.14)', alignItems: 'center', justifyContent: 'center' },
  costPill: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4, paddingVertical: 10, paddingHorizontal: 12, borderRadius: 14, backgroundColor: '#EFF6FF' },
  magic: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, borderRadius: 16, backgroundColor: '#FFF4CC', borderWidth: 1, borderColor: '#FFD966' },
  magicIcon: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#0F172A', alignItems: 'center', justifyContent: 'center' },
  tabs: { flexDirection: 'row', marginHorizontal: 24, borderBottomWidth: 1, borderBottomColor: C.line },
  tab: { alignItems: 'center', gap: 4, paddingVertical: 10, borderBottomWidth: 2.5, borderBottomColor: 'transparent', width: '100%' },
  tabOn: { borderBottomColor: C.ink },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  avatar: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center' },
  newTrip: { height: 36, paddingHorizontal: 14, borderRadius: 18, borderWidth: 1.5, borderStyle: 'dashed', borderColor: '#94A3B8', backgroundColor: C.white, justifyContent: 'center' },
  track: { height: 8, borderRadius: 4, backgroundColor: '#E2E8F0', overflow: 'hidden' },
  fill: { height: 8, borderRadius: 4, backgroundColor: C.primary },
  stepDot: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  stepLine: { flex: 1, width: 2, backgroundColor: C.edge, marginTop: 4 },
  stayCard: { borderRadius: 20, backgroundColor: C.white, borderWidth: 2, overflow: 'hidden' },
  banner: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 10 },
  stayTile: { width: 52, height: 52, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  pay: { height: 46, borderRadius: 14, backgroundColor: C.primary, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  noStay: { padding: 14, borderRadius: 18, borderWidth: 2, borderStyle: 'dashed', borderColor: '#93C5FD', backgroundColor: C.soft, gap: 2 },
  checklist: { borderRadius: 20, backgroundColor: C.white, borderWidth: 1, borderColor: C.line, paddingHorizontal: 12, paddingBottom: 4 },
  check: { minHeight: 46, flexDirection: 'row', alignItems: 'center', gap: 10, borderTopWidth: 1, borderTopColor: '#F1F5F9' },
  box: { width: 22, height: 22, borderRadius: 7, borderWidth: 2, borderColor: C.edge, alignItems: 'center', justifyContent: 'center' },
  boxOn: { backgroundColor: C.green, borderColor: C.green },
  ai: { borderRadius: 22, padding: 14, gap: 10 },
  aiDay: { height: 30, paddingHorizontal: 10, borderRadius: 10, backgroundColor: 'rgba(255,255,255,0.12)', justifyContent: 'center' },
  aiInput: { minHeight: 64, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.1)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.18)', color: C.white, fontSize: 14, padding: 10, textAlignVertical: 'top' },
  aiChip: { height: 30, paddingHorizontal: 10, borderRadius: 15, borderWidth: 1, borderColor: 'rgba(255,255,255,0.25)', justifyContent: 'center' },
  aiBtn: { height: 46, borderRadius: 14, backgroundColor: '#FDE68A', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  item: { padding: 12, borderRadius: 16, backgroundColor: C.white, borderWidth: 1, borderColor: C.line },
  kindDot: { width: 8, height: 8, borderRadius: 4 },
  pencil: { width: 30, height: 30, borderRadius: 15, backgroundColor: '#F1F5F9', alignItems: 'center', justifyContent: 'center' },
  input: { height: 42, borderRadius: 12, borderWidth: 1, borderColor: C.edge, backgroundColor: C.white, paddingHorizontal: 10, fontSize: 14, color: C.ink },
  smallBtn: { height: 40, borderRadius: 12, borderWidth: 1.5, borderColor: C.edge, alignItems: 'center', justifyContent: 'center', backgroundColor: C.white },
  addRow: { height: 40, borderRadius: 12, borderWidth: 1.5, borderStyle: 'dashed', borderColor: '#93C5FD', alignItems: 'center', justifyContent: 'center' },
  addPanel: { padding: 12, borderRadius: 18, backgroundColor: '#F8FAFC', borderWidth: 1, borderColor: C.line, gap: 8 },
  idea: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, borderRadius: 14, backgroundColor: C.white, borderWidth: 1, borderColor: C.line },
  memories: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 20, backgroundColor: C.white, borderWidth: 1, borderColor: C.line },
  memoriesArt: { width: 48, height: 48, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  cost: { padding: 16, borderRadius: 20, backgroundColor: C.white, borderWidth: 1, borderColor: C.line, gap: 8 },
  rule: { height: 1, backgroundColor: C.line, marginVertical: 2 },
  emptyTrip: { alignItems: 'center', gap: 8, padding: 22, borderRadius: 24, backgroundColor: C.white, borderWidth: 1, borderColor: C.line },
  emptyIcon: { width: 60, height: 60, borderRadius: 30, backgroundColor: C.soft, alignItems: 'center', justifyContent: 'center' },
  emptyBtn: { marginTop: 6, height: 48, paddingHorizontal: 24, borderRadius: 16, backgroundColor: C.primary, justifyContent: 'center' },
  paneCard: { padding: 14, borderRadius: 20, backgroundColor: C.white, borderWidth: 1, borderColor: C.line, gap: 8 },
  booking: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 20, backgroundColor: C.white, borderWidth: 1, borderColor: C.line },
  status: { alignSelf: 'flex-start', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 8, marginTop: 2 },
  payTag: { height: 32, paddingHorizontal: 12, borderRadius: 10, backgroundColor: C.primary, justifyContent: 'center' },
  sosCard: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 20, backgroundColor: C.redSoft, borderWidth: 1.5, borderColor: '#FECACA' },
  sosBadge: { width: 52, height: 52, borderRadius: 26, backgroundColor: C.red, alignItems: 'center', justifyContent: 'center' },
  setting: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 10 },
  settingLine: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line },
  fitCard: { padding: 14, borderRadius: 16, backgroundColor: '#FFF4CC', borderWidth: 1, borderColor: '#FFD966', gap: 10 },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  tag: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 10, backgroundColor: C.white },
});

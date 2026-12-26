import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';

import { api, errorMessage } from '../src/api';
import { addDays, hhmm, isoDate, monthName } from '../src/format';
import { Tag } from '../src/kit';
import { PlanSheet, dayTitle } from '../src/plan';
import { useTrips } from '../src/trips';
import type { Like, Pace, PlanItem, TripDetail } from '../src/types';
import { BottomBar, Button, C, Card, Chip, FadeIn, H1, PressableScale, RoundButton, Screen, Segmented, T, haptic, smooth, useToast } from '../src/ui';
import { useAsync } from '../src/useAsync';

const LIKES: { key: Like; label: string; emoji: string }[] = [
  { key: 'beach', label: 'Beach', emoji: '🏖' },
  { key: 'culture', label: 'Culture', emoji: '🕌' },
  { key: 'food', label: 'Food', emoji: '🍛' },
  { key: 'spa', label: 'Spa', emoji: '💆' },
  { key: 'adventure', label: 'Adventure', emoji: '🚤' },
  { key: 'photo', label: 'Photos', emoji: '📸' },
  { key: 'shopping', label: 'Markets', emoji: '🛍' },
];
const THEME: Record<Like, string> = {
  beach: 'beach swim sea',
  culture: 'culture history old town',
  food: 'local food lunch',
  spa: 'spa relax massage',
  adventure: 'adventure snorkel boat dhow',
  photo: 'photo sunset golden',
  shopping: 'walk guide market',
};
const MAX_DAYS = 14;
const WEEK = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

const today = () => {
  const n = new Date();
  return new Date(n.getFullYear(), n.getMonth(), n.getDate());
};

/** A month you can page through. Tap the first day, then the last. */
function RangeCalendar({ start, end, onChange }: { start: Date | null; end: Date | null; onChange: (s: Date | null, e: Date | null) => void }) {
  const [month, setMonth] = useState(() => {
    const b = start ?? today();
    return new Date(b.getFullYear(), b.getMonth(), 1);
  });
  const first = today();
  const cells = useMemo(() => {
    const lead = (month.getDay() + 6) % 7; // Monday first
    const count = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
    return [...Array(lead).fill(null), ...Array.from({ length: count }, (_, i) => new Date(month.getFullYear(), month.getMonth(), i + 1))];
  }, [month]);
  const canBack = month > new Date(first.getFullYear(), first.getMonth(), 1);

  const pick = (d: Date) => {
    haptic.select();
    if (!start || end || d < start) onChange(d, null);
    else if (Math.round((d.getTime() - start.getTime()) / 86_400_000) + 1 > MAX_DAYS) onChange(start, addDays(start, MAX_DAYS - 1));
    else onChange(start, d);
  };
  const inRange = (d: Date) => start && end && d >= start && d <= end;
  const isEdge = (d: Date) => (start && d.getTime() === start.getTime()) || (end && d.getTime() === end.getTime());

  return (
    <Card style={{ padding: 14, gap: 10 }}>
      <View style={styles.monthRow}>
        <PressableScale disabled={!canBack} onPress={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))} style={[styles.monthBtn, !canBack && { opacity: 0.3 }]} accessibilityLabel="Previous month">
          <Ionicons name="chevron-back" size={18} color={C.ink} />
        </PressableScale>
        <T weight="700">
          {monthName(month)} {month.getFullYear()}
        </T>
        <PressableScale onPress={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))} style={styles.monthBtn} accessibilityLabel="Next month">
          <Ionicons name="chevron-forward" size={18} color={C.ink} />
        </PressableScale>
      </View>
      <View style={styles.grid}>
        {WEEK.map((w, i) => (
          <View key={`h${i}`} style={styles.cell}>
            <T size={12} weight="700" color={C.faint}>
              {w}
            </T>
          </View>
        ))}
        {cells.map((d, i) =>
          d ? (
            <Pressable key={i} disabled={d < first} onPress={() => pick(d)} style={styles.cell} accessibilityLabel={d.toDateString()}>
              <View style={[styles.day, inRange(d) && styles.dayIn, isEdge(d) && styles.dayEdge]}>
                <T size={14} weight={isEdge(d) ? '700' : '500'} color={isEdge(d) ? C.white : d < first ? C.edge : C.ink}>
                  {d.getDate()}
                </T>
              </View>
            </Pressable>
          ) : (
            <View key={i} style={styles.cell} />
          ),
        )}
      </View>
    </Card>
  );
}

/** Soft pulsing card shown while the trip is being planned. */
function Planning() {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(v, { toValue: 1, duration: 700, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      Animated.timing(v, { toValue: 0, duration: 700, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [v]);
  return (
    <Animated.View style={{ opacity: v.interpolate({ inputRange: [0, 1], outputRange: [0.55, 1] }), transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.98, 1] }) }] }}>
      <Card style={{ padding: 28, alignItems: 'center', gap: 10 }}>
        <Ionicons name="calendar-outline" size={30} color={C.primary} />
        <T size={18} weight="700">
          Planning your days…
        </T>
        <T color={C.muted} style={{ textAlign: 'center' }}>
          Matching places and services to what you like.
        </T>
      </Card>
    </Animated.View>
  );
}

export default function PlanForMe() {
  const params = useLocalSearchParams<{ place?: string }>();
  const toast = useToast();
  const { trips, current, apply, choose, remove } = useTrips();
  const places = useAsync(() => api.destinations(), []);
  const [slug, setSlug] = useState<string | null>(params.place ?? current?.destination.slug ?? null);
  const [start, setStart] = useState<Date | null>(null);
  const [end, setEnd] = useState<Date | null>(null);
  const [likes, setLikes] = useState<Like[]>(['beach', 'culture', 'food']);
  const [pace, setPace] = useState<Pace>('balanced');
  const [prompt, setPrompt] = useState('');
  const [busy, setBusy] = useState(false);
  const [trip, setTrip] = useState<TripDetail | null>(null);
  const [created, setCreated] = useState(false);
  const [againDay, setAgainDay] = useState<number | null>(null);
  const [adding, setAdding] = useState<number | null>(null);

  useEffect(() => {
    if (!slug && places.data?.length) setSlug(places.data[0].slug);
  }, [slug, places.data]);

  const days = start && end ? Math.round((end.getTime() - start.getTime()) / 86_400_000) + 1 : 0;
  const placeName = places.data?.find((p) => p.slug === slug)?.name ?? '';

  const show = (t: TripDetail) => {
    smooth(300);
    setTrip(t);
    apply(t);
  };

  const plan = async () => {
    if (!slug || !start || !end) return;
    setBusy(true);
    try {
      // Reuse a trip to the same place on the same dates, so nothing you added there is lost.
      const same = trips.find((t) => t.destination.slug === slug && t.start_date === isoDate(start) && t.end_date === isoDate(end));
      let base: TripDetail;
      if (same) {
        base = await api.trip(same.id);
        setCreated(false);
      } else {
        base = await api.createTrip({ destination_slug: slug, start_date: isoDate(start), end_date: isoDate(end), adults: 2, kids: 0 });
        setCreated(true);
      }
      const t = await api.planTrip(base.id, { likes, pace, prompt: prompt.trim() });
      haptic.success();
      choose(t.id);
      show(t);
    } catch (e) {
      toast(errorMessage(e), 'error');
    } finally {
      setBusy(false);
    }
  };

  const removeItem = async (it: PlanItem) => {
    if (!trip) return;
    haptic.firm();
    try {
      show(await api.deletePlanItem(trip.id, it.id));
    } catch (e) {
      toast(errorMessage(e), 'error');
    }
  };

  const planAgain = async (day: number) => {
    if (!trip) return;
    setAgainDay(day);
    try {
      const theme = likes.length ? THEME[likes[(day + 1) % likes.length]] : '';
      show(await api.planDay(trip.id, day, `${theme} ${prompt}`.trim(), true));
      haptic.success();
    } catch (e) {
      toast(errorMessage(e), 'error');
    } finally {
      setAgainDay(null);
    }
  };

  const startOver = async () => {
    if (trip && created) await remove(trip.id).catch(() => undefined);
    smooth(300);
    setTrip(null);
    setCreated(false);
  };

  const byDay = useMemo(() => {
    if (!trip) return [];
    return Array.from({ length: trip.day_count }, (_, d) => trip.items.filter((i) => i.day === d).sort((a, b) => a.at.localeCompare(b.at)));
  }, [trip]);

  // ---------- result ----------
  if (trip) {
    return (
      <View style={{ flex: 1, backgroundColor: C.page }}>
        <Screen background={C.page} bottomSpace={120}>
          <View style={styles.pad}>
            <FadeIn style={{ gap: 14 }}>
              <View style={styles.topRow}>
                <RoundButton icon="chevron-back" label="Back" onPress={startOver} />
                <PressableScale onPress={startOver} style={styles.ghostPill}>
                  <Ionicons name="refresh" size={15} color={C.ink} />
                  <T size={13} weight="700">
                    Start over
                  </T>
                </PressableScale>
              </View>
              <H1>Your {trip.destination.name} trip</H1>
              <T color={C.muted} style={{ marginTop: -10 }}>
                {trip.day_count} days planned · tap × to drop something, or plan a day again
              </T>
            </FadeIn>

            {byDay.map((items, d) => (
              <FadeIn key={d} index={d}>
                <Card style={{ padding: 14, gap: 8 }}>
                  <View style={styles.dayHead}>
                    <View style={{ flex: 1 }}>
                      <T size={12} weight="700" color={C.faint}>
                        DAY {d + 1}
                      </T>
                      <T size={16} weight="700">
                        {dayTitle(trip, d)}
                      </T>
                    </View>
                    <PressableScale onPress={() => planAgain(d)} disabled={againDay != null} style={styles.again} accessibilityLabel={`Plan day ${d + 1} again`}>
                      <Ionicons name="sync" size={15} color={C.primary} />
                      <T size={13} weight="700" color={C.primary}>
                        {againDay === d ? 'Planning…' : 'Plan again'}
                      </T>
                    </PressableScale>
                  </View>
                  {items.length === 0 ? (
                    <T color={C.muted} style={{ paddingVertical: 6 }}>
                      A free day. Rest, or add something below.
                    </T>
                  ) : (
                    items.map((it) => (
                      <View key={it.id} style={styles.item}>
                        <T size={13} weight="700" color={C.primary} style={{ width: 46 }}>
                          {hhmm(it.at)}
                        </T>
                        <View style={{ flex: 1, gap: 1 }}>
                          <T weight="600">{it.title}</T>
                          {it.note ? (
                            <T size={13} color={C.faint} lines={2}>
                              {it.note.replace(/^Suggested · /, '')}
                            </T>
                          ) : null}
                        </View>
                        {!it.suggested ? <Tag label="Yours" bg={C.soft} ink={C.primary} /> : null}
                        <PressableScale onPress={() => removeItem(it)} style={styles.x} accessibilityLabel={`Remove ${it.title}`}>
                          <Ionicons name="close" size={16} color={C.faint} />
                        </PressableScale>
                      </View>
                    ))
                  )}
                  <PressableScale onPress={() => setAdding(d)} style={styles.add}>
                    <Ionicons name="add" size={16} color={C.ink} />
                    <T size={13} weight="700">
                      Add your own
                    </T>
                  </PressableScale>
                </Card>
              </FadeIn>
            ))}
          </View>
        </Screen>
        <BottomBar>
          <View>
            <T weight="700">{trip.items.length} things planned</T>
            <T size={13} color={C.muted}>
              You can change it any time
            </T>
          </View>
          <Button
            title="Done"
            icon="checkmark"
            onPress={() => {
              haptic.success();
              router.replace('/profile');
            }}
            style={{ height: 52, paddingHorizontal: 26 }}
          />
        </BottomBar>
        <AddOwnSheet
          day={adding}
          onClose={() => setAdding(null)}
          onAdd={async (title, at) => {
            if (adding == null) return;
            try {
              show(await api.addPlanItem(trip.id, { day: adding, at, title, kind: 'own' }));
              haptic.firm();
              setAdding(null);
            } catch (e) {
              toast(errorMessage(e), 'error');
            }
          }}
        />
      </View>
    );
  }

  // ---------- set-up ----------
  return (
    <View style={{ flex: 1, backgroundColor: C.page }}>
      <Screen background={C.page} bottomSpace={130}>
        <View style={styles.pad}>
          <FadeIn style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <RoundButton icon="chevron-back" label="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
            <T size={17} weight="800">
              Plan for me
            </T>
            <View style={{ width: 44 }} />
          </FadeIn>

          <FadeIn index={1} style={{ gap: 10 }}>
            <Step n={1} title="Where?" />
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.bleed} contentContainerStyle={styles.chips}>
              {(places.data ?? []).map((p) => (
                <Chip key={p.slug} label={p.name} on={p.slug === slug} tone="blue" onPress={() => setSlug(p.slug)} />
              ))}
            </ScrollView>
          </FadeIn>

          <FadeIn index={2} style={{ gap: 10 }}>
            <Step
              n={2}
              title="Which days?"
              right={
                start ? (
                  <T size={13} weight="700" color={C.primary}>
                    {end ? `${start.getDate()} ${monthName(start)} – ${end.getDate()} ${monthName(end)} · ${days} day${days > 1 ? 's' : ''}` : 'Now tap the last day'}
                  </T>
                ) : (
                  <T size={13} color={C.faint}>
                    Tap the first day
                  </T>
                )
              }
            />
            <RangeCalendar
              start={start}
              end={end}
              onChange={(s, e) => {
                smooth(180);
                setStart(s);
                setEnd(e);
              }}
            />
          </FadeIn>

          <FadeIn index={3} style={{ gap: 10 }}>
            <Step n={3} title="What do you like?" />
            <View style={styles.wrap}>
              {LIKES.map((l) => (
                <Chip
                  key={l.key}
                  label={l.label}
                  on={likes.includes(l.key)}
                  onPress={() => setLikes((v) => (v.includes(l.key) ? v.filter((k) => k !== l.key) : [...v, l.key]))}
                />
              ))}
            </View>
          </FadeIn>

          <FadeIn index={4} style={{ gap: 10 }}>
            <T size={14} weight="700">
              How full should the days be?
            </T>
            <Segmented<Pace>
              value={pace}
              onChange={setPace}
              options={[
                { key: 'relaxed', label: 'Relaxed' },
                { key: 'balanced', label: 'Balanced' },
                { key: 'full', label: 'Full' },
              ]}
            />
            <TextInput
              value={prompt}
              onChangeText={setPrompt}
              placeholder="Anything else? e.g. one rest day, sunset photos, no early mornings"
              placeholderTextColor={C.slate}
              style={styles.field}
              maxLength={300}
            />
          </FadeIn>

          {busy ? <Planning /> : null}
        </View>
      </Screen>
      <BottomBar>
        <View style={{ flexShrink: 1 }}>
          <T weight="700" lines={1}>
            {placeName || 'Choose a place'}
          </T>
          <T size={13} color={C.muted}>
            {days ? `${days} day${days > 1 ? 's' : ''}` : 'Pick your dates'}
          </T>
        </View>
        <Button title="Plan my trip" icon="sparkles" loading={busy} disabled={!slug || !days} onPress={plan} style={{ height: 52, paddingHorizontal: 22 }} />
      </BottomBar>
    </View>
  );
}

function Step({ n, title, right }: { n: number; title: string; right?: ReactNode }) {
  return (
    <View style={styles.step}>
      <View style={styles.stepNum}>
        <T size={12} weight="700" color={C.white}>
          {n}
        </T>
      </View>
      <T size={17} weight="800" style={{ flex: 1 }}>
        {title}
      </T>
      {right}
    </View>
  );
}

const TIMES = ['08:00', '10:00', '12:30', '15:00', '17:30', '19:30'];

function AddOwnSheet({ day, onClose, onAdd }: { day: number | null; onClose: () => void; onAdd: (title: string, at: string) => Promise<void> }) {
  const [title, setTitle] = useState('');
  const [at, setAt] = useState('10:00');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (day != null) {
      setTitle('');
      setAt('10:00');
    }
  }, [day]);
  return (
    <PlanSheet visible={day != null} onClose={onClose}>
      <T size={20} weight="700">
        Add to Day {(day ?? 0) + 1}
      </T>
      <TextInput value={title} onChangeText={setTitle} placeholder="e.g. Dinner with friends" placeholderTextColor={C.slate} style={styles.field} maxLength={120} autoFocus />
      <View style={styles.wrap}>
        {TIMES.map((t) => (
          <Chip key={t} small label={t} on={at === t} onPress={() => setAt(t)} />
        ))}
      </View>
      <Button
        title="Add"
        loading={busy}
        disabled={title.trim().length < 2}
        onPress={async () => {
          setBusy(true);
          await onAdd(title.trim(), at);
          setBusy(false);
        }}
      />
    </PlanSheet>
  );
}

const styles = StyleSheet.create({
  pad: { paddingHorizontal: 20, gap: 20 },
  bleed: { marginHorizontal: -20 },
  chips: { paddingHorizontal: 20, gap: 8 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  step: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  stepNum: { width: 24, height: 24, borderRadius: 12, backgroundColor: C.ink, alignItems: 'center', justifyContent: 'center' },
  monthRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  monthBtn: { width: 36, height: 36, borderRadius: 18, backgroundColor: C.bg, alignItems: 'center', justifyContent: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  cell: { width: `${100 / 7}%`, height: 42, alignItems: 'center', justifyContent: 'center' },
  day: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  dayIn: { backgroundColor: C.sky },
  dayEdge: { backgroundColor: C.primary },
  field: { backgroundColor: C.white, borderRadius: 14, borderWidth: 1, borderColor: C.line, paddingHorizontal: 14, height: 50, fontSize: 16, color: C.ink },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  ghostPill: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: C.white, borderWidth: 1, borderColor: C.line, paddingHorizontal: 14, height: 38, borderRadius: 999 },
  dayHead: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 2 },
  again: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: C.soft, paddingHorizontal: 12, height: 34, borderRadius: 999 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 8, borderTopWidth: 1, borderTopColor: C.line },
  x: { width: 30, height: 30, borderRadius: 15, backgroundColor: C.bg, alignItems: 'center', justifyContent: 'center' },
  add: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, height: 40, borderRadius: 12, borderWidth: 1, borderStyle: 'dashed', borderColor: C.edge, marginTop: 4 },
});

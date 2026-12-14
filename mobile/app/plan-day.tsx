import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Keyboard, ScrollView, StyleSheet, Switch, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { api, errorMessage } from '../src/api';
import { hhmm } from '../src/format';
import { SPOT, type SpotKind } from '../src/kit';
import { costLabel, dayCost, dayTitle, tripTotal } from '../src/plan';
import { useTrips } from '../src/trips';
import type { PlanItem } from '../src/types';
import { C, FadeIn, Loading, PressableScale, T, haptic, smooth, useToast } from '../src/ui';

const IDEAS = [
  'Calm beach day with the kids, halal lunch',
  'Culture and history, then a quiet spa',
  'Sunset boat trip and golden hour photos',
  'Slow morning, local food, early night',
];

const dotFor = (k: PlanItem['kind']) => SPOT[(k === 'own' ? 'own' : k) as SpotKind]?.color ?? C.ink;

/** Pick a day, say what you want, and Romoa fills that day. Opened from the top of your plans. */
export default function PlanDayPage() {
  const params = useLocalSearchParams<{ day?: string }>();
  const { current: trip, run } = useTrips();
  const toast = useToast();
  const insets = useSafeAreaInsets();
  const [day, setDay] = useState(() => Math.max(0, Number(params.day ?? 1) || 0));
  const [prompt, setPrompt] = useState('');
  const [replace, setReplace] = useState(false);
  const [busy, setBusy] = useState(false);
  const [added, setAdded] = useState<number[]>([]);
  const spin = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (trip && day >= trip.day_count) setDay(trip.day_count - 1);
  }, [trip, day]);

  useEffect(() => {
    if (!busy) return;
    const loop = Animated.loop(Animated.timing(spin, { toValue: 1, duration: 900, easing: Easing.linear, useNativeDriver: true }));
    loop.start();
    return () => {
      loop.stop();
      spin.setValue(0);
    };
  }, [busy, spin]);

  const back = () => (router.canGoBack() ? router.back() : router.replace('/profile'));

  if (!trip) {
    return (
      <View style={{ flex: 1, backgroundColor: C.page, paddingTop: insets.top }}>
        <Loading />
      </View>
    );
  }

  const items = trip.items.filter((i) => i.day === day);
  const cost = dayCost(trip, day);
  const total = tripTotal(trip);
  const hasRomoa = items.some((i) => i.suggested);

  const go = async () => {
    const text = prompt.trim();
    if (!text || busy) return;
    setBusy(true);
    Keyboard.dismiss();
    const before = new Set(trip.items.map((i) => i.id));
    try {
      const out = await run((id) => api.planDay(id, day, text, replace));
      const fresh = (out?.items ?? []).filter((i) => i.day === day && !before.has(i.id)).map((i) => i.id);
      smooth();
      haptic.success();
      setAdded(fresh);
      toast(fresh.length ? `Planned ${dayTitle(trip, day)}` : 'That day already has these. Try different words.', fresh.length ? 'ok' : 'info');
    } catch (e) {
      toast(errorMessage(e), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: C.page }}>
      <LinearGradient colors={['#0F172A', '#1E3A8A']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.head, { paddingTop: insets.top + 10 }]}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <PressableScale onPress={back} accessibilityRole="button" accessibilityLabel="Back" style={styles.back}>
            <Ionicons name="chevron-back" size={22} color={C.white} />
          </PressableScale>
          <View style={{ flex: 1 }}>
            <T size={20} weight="700" color={C.white}>
              ✨ Plan a day for me
            </T>
            <T size={13} color="#CBD5E1" lines={1}>
              {trip.destination.name} · {trip.day_count} {trip.day_count === 1 ? 'day' : 'days'}
            </T>
          </View>
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingTop: 16 }}>
          {Array.from({ length: trip.day_count }, (_, i) => {
            const on = i === day;
            const n = trip.items.filter((x) => x.day === i).length;
            return (
              <PressableScale
                key={i}
                haptic="select"
                onPress={() => {
                  smooth();
                  setDay(i);
                  setAdded([]);
                }}
                accessibilityRole="tab"
                accessibilityState={{ selected: on }}
                style={[styles.day, on ? styles.dayOn : null]}
              >
                <T size={13} weight="700" color={on ? C.ink : C.white}>
                  Day {i + 1}
                </T>
                <T size={11} color={on ? C.muted : '#CBD5E1'}>
                  {n ? `${n} planned` : 'Empty'}
                </T>
              </PressableScale>
            );
          })}
        </ScrollView>
      </LinearGradient>

      <ScrollView contentContainerStyle={{ padding: 20, gap: 16, paddingBottom: insets.bottom + 40 }} keyboardShouldPersistTaps="handled">
        <View style={styles.card}>
          <T size={16} weight="700">
            What do you want on {dayTitle(trip, day)}?
          </T>
          <TextInput
            value={prompt}
            onChangeText={setPrompt}
            multiline
            maxLength={300}
            placeholder="A calm beach day with the kids, halal lunch and sunset photos"
            placeholderTextColor={C.slate}
            accessibilityLabel="Describe the day you want"
            style={styles.input}
          />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {IDEAS.map((q) => (
              <PressableScale key={q} haptic="select" onPress={() => setPrompt(q)} style={[styles.chip, prompt === q ? styles.chipOn : null]}>
                <T size={12} weight="600" color={prompt === q ? C.white : C.body}>
                  {q}
                </T>
              </PressableScale>
            ))}
          </View>
          {hasRomoa ? (
            <View style={styles.switchRow}>
              <T size={13} color={C.body} style={{ flex: 1 }}>
                Replace Romoa's earlier ideas for this day. Your own plans stay.
              </T>
              <Switch value={replace} onValueChange={setReplace} trackColor={{ true: C.primary, false: C.edge }} accessibilityLabel="Replace earlier ideas" />
            </View>
          ) : null}
          <PressableScale haptic="firm" onPress={go} disabled={busy || !prompt.trim()} accessibilityRole="button" style={[styles.go, !prompt.trim() ? { opacity: 0.5 } : null]}>
            {busy ? (
              <Animated.View style={{ transform: [{ rotate: spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] }) }] }}>
                <Ionicons name="sync" size={18} color={C.white} />
              </Animated.View>
            ) : (
              <Ionicons name="sparkles" size={18} color="#FDE68A" />
            )}
            <T size={15} weight="700" color={C.white}>
              {busy ? 'Planning…' : `Plan Day ${day + 1}`}
            </T>
          </PressableScale>
        </View>

        <FadeIn key={day} style={styles.card}>
          <View style={styles.between}>
            <T size={16} weight="700">
              Day {day + 1} plan
            </T>
            <T size={14} weight="700" color={C.primary}>
              {cost.cents ? costLabel(cost.cents, trip.currency, cost.estimated) : 'No costs yet'}
            </T>
          </View>
          {items.length === 0 ? (
            <T size={14} color={C.muted}>
              Nothing planned yet. Say what you want above and Romoa fills the day.
            </T>
          ) : (
            items.map((it) => (
              <View key={it.id} style={[styles.item, added.includes(it.id) ? styles.itemNew : null]}>
                <View style={[styles.dot, { backgroundColor: dotFor(it.kind) }]} />
                <T size={13} weight="700" color={C.primary} style={{ width: 44 }}>
                  {hhmm(it.at)}
                </T>
                <View style={{ flex: 1 }}>
                  <T size={14} weight="700" lines={2}>
                    {it.title}
                  </T>
                  {added.includes(it.id) ? (
                    <T size={11} weight="700" color={C.green}>
                      New
                    </T>
                  ) : null}
                </View>
                <T size={13} weight="600" color={it.cost_cents ? C.ink : C.faint}>
                  {it.cost_cents ? costLabel(it.cost_cents, trip.currency, !!it.cost_estimated) : 'Free'}
                </T>
              </View>
            ))
          )}
        </FadeIn>

        <View style={styles.total}>
          <View style={{ flex: 1 }}>
            <T size={12} weight="700" color="#BFDBFE" style={{ letterSpacing: 0.6 }}>
              WHOLE TRIP SO FAR
            </T>
            <T size={24} weight="700" color={C.white}>
              {costLabel(total.cents, trip.currency, total.estimated)}
            </T>
            <T size={12} color="#DBEAFE">
              {total.estimated ? '≈ means Romoa estimated it. Change any amount in your plans.' : 'From what you booked and typed.'}
            </T>
          </View>
        </View>

        <PressableScale onPress={back} accessibilityRole="button" style={styles.done}>
          <T size={15} weight="700" color={C.primary}>
            Done · back to my plans
          </T>
        </PressableScale>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  head: { paddingHorizontal: 20, paddingBottom: 18, borderBottomLeftRadius: 28, borderBottomRightRadius: 28 },
  back: { width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.14)', alignItems: 'center', justifyContent: 'center' },
  day: { minWidth: 78, paddingVertical: 8, paddingHorizontal: 12, borderRadius: 16, backgroundColor: 'rgba(255,255,255,0.12)', alignItems: 'center', gap: 1 },
  dayOn: { backgroundColor: C.white },
  card: { padding: 16, borderRadius: 22, backgroundColor: C.white, borderWidth: 1, borderColor: C.line, gap: 12 },
  input: { minHeight: 76, padding: 12, borderRadius: 14, backgroundColor: C.bg, fontSize: 15, color: C.ink, textAlignVertical: 'top' },
  chip: { paddingHorizontal: 10, paddingVertical: 7, borderRadius: 14, backgroundColor: C.bg, borderWidth: 1, borderColor: C.line },
  chipOn: { backgroundColor: C.ink, borderColor: C.ink },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  go: { height: 50, borderRadius: 999, backgroundColor: C.ink, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center' },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  item: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, paddingHorizontal: 10, borderRadius: 14, backgroundColor: C.bg },
  itemNew: { backgroundColor: '#F0FDF4', borderWidth: 1, borderColor: '#BBF7D0' },
  dot: { width: 10, height: 10, borderRadius: 5 },
  total: { flexDirection: 'row', padding: 18, borderRadius: 22, backgroundColor: C.primary },
  done: { alignSelf: 'center', paddingVertical: 12, paddingHorizontal: 18 },
});

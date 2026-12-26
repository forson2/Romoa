import { router } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, View } from 'react-native';

import { isoDate } from './format';
import { H as C } from './host';
import type { GuestBooking } from './types';
import { T } from './ui';

const INK3 = '#7A808C';
const LABEL_W = 78;
const ROW_H = 36;

type Bar = { b: GuestBooking; start: number; len: number; kind: 'booked' | 'in' | 'request' };

/** One booking as a bar that slides out from its first night. */
function BarView({ bar, cell, i }: { bar: Bar; cell: number; i: number }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(v, { toValue: 1, duration: 600, delay: 250 + i * 30, easing: Easing.bezier(0.23, 1, 0.32, 1), useNativeDriver: false }).start();
  }, [v, i]);
  const w = Math.max(10, bar.len * cell - 4);
  const look =
    bar.kind === 'request'
      ? { bg: '#FDF0E1', ink: '#C86A12', border: '#C86A12', dashed: true }
      : bar.kind === 'in'
        ? { bg: C.soft, ink: C.primary, border: C.primary, dashed: false }
        : { bg: C.primary, ink: '#FFFFFF', border: C.primary, dashed: false };
  return (
    <Animated.View style={{ position: 'absolute', left: LABEL_W + 2 + bar.start * cell, top: 6, height: 24, width: v.interpolate({ inputRange: [0, 1], outputRange: [0, w] }) }}>
      <Pressable
        onPress={() => router.navigate('/business/bookings')}
        accessibilityLabel={`${bar.b.guest_name}, ${bar.b.room_name}`}
        style={[styles.bar, { backgroundColor: look.bg, borderColor: look.border, borderStyle: look.dashed ? 'dashed' : 'solid', borderWidth: bar.kind === 'booked' ? 0 : 1.5 }]}
      >
        <T size={11} weight="600" color={look.ink} lines={1}>
          {bar.b.guest_name.split(' ')[0]}
        </T>
      </Pressable>
    </Animated.View>
  );
}

/** Romoa Host · this week: one row per room, each booking a bar across its nights. */
export function WeekGrid({ list }: { list: GuestBooking[] }) {
  const [w, setW] = useState(0);
  const days = useMemo(() => {
    const t = new Date();
    return Array.from({ length: 7 }, (_, i) => new Date(t.getFullYear(), t.getMonth(), t.getDate() + i));
  }, []);
  const first = isoDate(days[0]);
  const end = isoDate(new Date(days[0].getFullYear(), days[0].getMonth(), days[0].getDate() + 7));

  // Lanes: rooms by name; a second booking that overlaps in the same room gets its own lane.
  const lanes = useMemo(() => {
    const live = list.filter((b) => ['held', 'checked_in'].includes(b.status) && b.check_in < end && b.check_out > first);
    const out: { room: string; bars: Bar[] }[] = [];
    const dayIdx = (d: string) => Math.round((new Date(d).getTime() - new Date(first).getTime()) / 86_400_000);
    for (const b of [...live].sort((a, c) => a.room_name.localeCompare(c.room_name) || a.check_in.localeCompare(c.check_in))) {
      const start = Math.max(0, dayIdx(b.check_in));
      const stop = Math.min(7, dayIdx(b.check_out));
      const bar: Bar = { b, start, len: Math.max(1, stop - start), kind: b.status === 'checked_in' ? 'in' : b.accepted_at ? 'booked' : 'request' };
      const lane = out.find((l) => l.room === b.room_name && l.bars.every((x) => x.start + x.len <= start || start + bar.len <= x.start));
      if (lane) lane.bars.push(bar);
      else out.push({ room: b.room_name, bars: [bar] });
    }
    return out;
  }, [list, first, end]);

  const cell = w ? (w - LABEL_W) / 7 : 0;
  let n = 0;
  return (
    <View style={styles.card} onLayout={(e) => setW(e.nativeEvent.layout.width - 24)}>
      {cell ? (
        <>
          <View style={{ flexDirection: 'row', paddingLeft: LABEL_W }}>
            {days.map((d, i) => (
              <View key={i} style={{ width: cell, alignItems: 'center' }}>
                <T size={11} weight={i === 0 ? '700' : '500'} color={i === 0 ? C.primary : INK3}>
                  {d.toLocaleDateString('en-GB', { weekday: 'narrow' })}
                </T>
                <T size={12.5} weight={i === 0 ? '700' : '500'} color={i === 0 ? C.primary : INK3}>
                  {d.getDate()}
                </T>
              </View>
            ))}
          </View>
          <T size={10.5} weight="600" color={INK3} style={{ letterSpacing: 0.8, marginTop: 4 }}>
            ROOMS
          </T>
          {lanes.length ? <View pointerEvents="none" style={[styles.todayLine, { left: LABEL_W + 12 + cell / 2 - 1, height: lanes.length * ROW_H + 22 }]} /> : null}
          {lanes.length === 0 ? (
            <T size={13} color={INK3} style={{ paddingVertical: 10 }}>
              No guests this week yet.
            </T>
          ) : (
            lanes.map((l, li) => (
              <View key={`${l.room}-${li}`} style={[styles.row, li > 0 && { borderTopWidth: 1, borderTopColor: '#F0EEEA' }]}>
                <View style={{ width: LABEL_W, justifyContent: 'center', height: ROW_H }}>
                  <T size={11.5} weight="600" color={C.body} lines={2} style={{ lineHeight: 14 }}>
                    {l.room}
                  </T>
                </View>
                {l.bars.map((bar) => (
                  <BarView key={bar.b.id} bar={bar} cell={cell} i={n++} />
                ))}
              </View>
            ))
          )}
          <View style={styles.legend}>
            {[
              [C.primary, 'Booked', false],
              [C.soft, 'Checked in', false],
              ['#FDF0E1', 'Request', true],
            ].map(([c, l, dashed]) => (
              <View key={l as string} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <View style={{ width: 14, height: 10, borderRadius: 3, backgroundColor: c as string, borderWidth: dashed ? 1 : 0, borderStyle: 'dashed', borderColor: '#C86A12' }} />
                <T size={11.5} color={INK3}>
                  {l as string}
                </T>
              </View>
            ))}
          </View>
        </>
      ) : (
        <View style={{ height: 120 }} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 14, backgroundColor: C.white, borderWidth: 1, borderColor: C.line, paddingTop: 14, paddingHorizontal: 12, paddingBottom: 10, gap: 4 },
  row: { height: ROW_H, position: 'relative' },
  todayLine: { position: 'absolute', top: 44, width: 2, borderRadius: 1, backgroundColor: '#C86A12', opacity: 0.8 },
  bar: { flex: 1, borderRadius: 7, paddingHorizontal: 6, justifyContent: 'center', overflow: 'hidden' },
  legend: { flexDirection: 'row', gap: 14, flexWrap: 'wrap', paddingTop: 8, borderTopWidth: 1, borderTopColor: '#F0EEEA', marginTop: 4 },
});

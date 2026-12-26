import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';

import { api } from './api';
import { cash } from './business';
import { H as C } from './host';
import type { Dashboard, Earnings } from './types';
import { FadeIn, PressableScale, T } from './ui';

function Bar({ h, color, i }: { h: number; color: string; i: number }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(v, { toValue: h, duration: 600, delay: 300 + i * 50, easing: Easing.bezier(0.23, 1, 0.32, 1), useNativeDriver: false }).start();
  }, [v, h, i]);
  return <Animated.View style={{ width: '100%', height: v, borderRadius: 5, backgroundColor: color }} />;
}

/** Romoa Host · Analytics top: money earned this month as weekly bars, then room numbers. */
export function HostMoneyCard() {
  const [earn, setEarn] = useState<Earnings | null>(null);
  const [dash, setDash] = useState<Dashboard | null>(null);
  useEffect(() => {
    api.biz.earnings().then(setEarn).catch(() => undefined);
    api.biz.dashboard().then(setDash).catch(() => undefined);
  }, []);
  if (!earn) return null;
  const weeks = earn.weeks ?? [];
  const max = Math.max(1, ...weeks.map((w) => w.cents));
  const today = new Date().getDate();
  const nowIdx = Math.min(weeks.length - 1, Math.floor((today - 1) / 7));
  const prev = earn.months?.length > 1 ? earn.months[earn.months.length - 2].cents : 0;
  const change = prev ? Math.round(((earn.month_earn_cents - prev) / prev) * 100) : null;
  const t = dash?.tonight;
  const occ = t && t.rooms ? Math.round((t.booked / t.rooms) * 100) : null;
  return (
    <View style={{ gap: 22 }}>
      <FadeIn style={styles.card}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <T size={12} weight="600" color="#9BA3B0" style={{ letterSpacing: 0.9 }}>
            MONEY EARNED
          </T>
          <PressableScale onPress={() => router.push('/business/earnings')} accessibilityRole="link">
            <T size={13} weight="600" color="#7FD3E8">
              Money
            </T>
          </PressableScale>
        </View>
        <T size={34} weight="700" color="#FFFFFF" style={{ letterSpacing: -1, lineHeight: 38 }}>
          {cash(earn.month_earn_cents, earn.currency)}
        </T>
        {change != null ? (
          <T size={12.5} color={change >= 0 ? '#5FD39A' : '#F29B9B'}>
            {change >= 0 ? '+' : ''}
            {change}% vs {earn.months[earn.months.length - 2].label}
          </T>
        ) : null}
        <View style={styles.bars}>
          {weeks.map((w, i) => (
            <View key={w.label} style={{ flex: 1, alignItems: 'center', gap: 6, justifyContent: 'flex-end' }}>
              <Bar h={Math.max(6, (w.cents / max) * 80)} color={i === nowIdx ? '#7FD3E8' : i < nowIdx ? C.primary : '#3A3F49'} i={i} />
              <T size={10.5} color="#9BA3B0">
                {w.label}
              </T>
            </View>
          ))}
        </View>
        <View style={{ flexDirection: 'row', gap: 12 }}>
          {[
            ['#7FD3E8', 'Now'],
            [C.primary, 'Earned'],
            ['#3A3F49', 'Booked ahead'],
          ].map(([c, l]) => (
            <View key={l} style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
              <View style={{ width: 9, height: 9, borderRadius: 2, backgroundColor: c }} />
              <T size={11} color="#9BA3B0">
                {l}
              </T>
            </View>
          ))}
        </View>
        <View style={styles.split}>
          <View style={{ flex: 1 }}>
            <T size={11.5} color="#9BA3B0">
              Bookings
            </T>
            <T size={17} weight="700" color="#FFFFFF">
              {earn.month_bookings}
            </T>
          </View>
          <View style={{ flex: 1 }}>
            <T size={11.5} color="#9BA3B0">
              Romoa fee
            </T>
            <T size={17} weight="700" color="#FFFFFF">
              {cash(earn.month_fee_cents, earn.currency)}
            </T>
          </View>
        </View>
      </FadeIn>

      <FadeIn index={1} style={{ gap: 8 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
          <T size={12} weight="600" color="#7A808C" style={{ letterSpacing: 0.9 }}>
            ROOMS
          </T>
          <PressableScale onPress={() => router.push('/business/listings')} accessibilityRole="link">
            <T size={13.5} weight="600" color={C.primary}>
              Rooms & extras
            </T>
          </PressableScale>
        </View>
        <View style={styles.stats}>
          {[
            ['Booked tonight', occ != null ? `${occ}%` : '–'],
            ['Rooms', t ? String(t.rooms) : '–'],
            ['Bookings', String(earn.month_bookings)],
          ].map(([l, v]) => (
            <View key={l} style={styles.stat}>
              <T size={11.5} color="#7A808C">
                {l}
              </T>
              <T size={19} weight="700">
                {v}
              </T>
            </View>
          ))}
        </View>
      </FadeIn>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 16, backgroundColor: C.ink, padding: 16, gap: 10 },
  bars: { flexDirection: 'row', gap: 8, height: 110, alignItems: 'flex-end', marginTop: 6 },
  split: { flexDirection: 'row', gap: 12, borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.12)', paddingTop: 12, marginTop: 4 },
  stats: { flexDirection: 'row', gap: 8, padding: 10, borderRadius: 14, backgroundColor: C.white, borderWidth: 1, borderColor: C.line },
  stat: { flex: 1, padding: 10, borderRadius: 10, backgroundColor: '#F7F6F3', gap: 2 },
});

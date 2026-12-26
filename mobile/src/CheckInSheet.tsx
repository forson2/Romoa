/** The guest reads their 4-digit code out, the front desk taps it in, and the guest is checked in. */
import { Ionicons } from '@expo/vector-icons';
import { useEffect, useRef, useState } from 'react';
import { Animated, Pressable, StyleSheet, View } from 'react-native';

import { api, errorMessage } from './api';
import { H as C } from './host';
import { INK3 } from './hostKit';
import { PlanSheet } from './plan';
import type { GuestBooking } from './types';
import { T, haptic } from './ui';

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'del'];

export function CheckInSheet({ booking, visible, onClose, onDone, onNoShow }: { booking: GuestBooking; visible: boolean; onClose: () => void; onDone: (b: GuestBooking) => void; onNoShow: () => void }) {
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const shake = useRef(new Animated.Value(0)).current;
  const first = booking.guest_name.split(' ')[0];

  useEffect(() => {
    if (visible) {
      setCode('');
      setProblem(null);
    }
  }, [visible]);

  const send = async (full: string) => {
    setBusy(true);
    try {
      const b = await api.biz.checkIn(booking.id, full);
      haptic.success();
      onDone(b);
    } catch (e) {
      haptic.error();
      setProblem(errorMessage(e));
      setCode('');
      Animated.sequence([8, -8, 6, -6, 0].map((x) => Animated.timing(shake, { toValue: x, duration: 55, useNativeDriver: true }))).start();
    } finally {
      setBusy(false);
    }
  };

  const press = (k: string) => {
    if (busy) return;
    haptic.select();
    setProblem(null);
    if (k === 'del') return setCode((c) => c.slice(0, -1));
    const next = (code + k).slice(0, 4);
    setCode(next);
    if (next.length === 4) send(next);
  };

  return (
    <PlanSheet visible={visible} onClose={onClose} background={C.white}>
      <View style={{ gap: 16 }}>
        <View style={{ gap: 4 }}>
          <T size={20} weight="700">
            Ask {first} for their code
          </T>
          <T size={14} color={C.body} style={{ lineHeight: 20 }}>
            It's on the booking in their Romoa app. The code proves they arrived and releases your payout.
          </T>
        </View>
        <Animated.View style={[styles.dots, { transform: [{ translateX: shake }] }]} accessibilityLabel={`${code.length} of 4 digits`}>
          {[0, 1, 2, 3].map((i) => (
            <View key={i} style={[styles.dot, i < code.length ? { backgroundColor: C.ink, borderColor: C.ink } : null]} />
          ))}
        </Animated.View>
        <View style={styles.keys}>
          {KEYS.map((k, i) =>
            k ? (
              <Pressable key={k} onPress={() => press(k)} accessibilityRole="button" accessibilityLabel={k === 'del' ? 'Delete' : k} style={({ pressed }) => [styles.key, pressed ? { backgroundColor: '#E3E0DA' } : null]}>
                {k === 'del' ? (
                  <Ionicons name="backspace-outline" size={21} color={C.ink} />
                ) : (
                  <T size={21} weight="500">
                    {k}
                  </T>
                )}
              </Pressable>
            ) : (
              <View key={i} style={[styles.key, { backgroundColor: 'transparent' }]} />
            ),
          )}
        </View>
        <T size={12.5} color={problem ? C.red : INK3} style={{ textAlign: 'center' }}>
          {busy ? 'Checking the code…' : problem ?? 'Four digits'}
        </T>
        <Pressable onPress={onNoShow} accessibilityRole="button" hitSlop={8} style={{ alignSelf: 'center' }}>
          <T size={13.5} weight="600" color={C.red}>
            {first} didn't come
          </T>
        </Pressable>
      </View>
    </PlanSheet>
  );
}

const styles = StyleSheet.create({
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 14 },
  dot: { width: 16, height: 16, borderRadius: 8, borderWidth: 2, borderColor: C.edge, backgroundColor: C.white },
  keys: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  key: { width: '31.5%', flexGrow: 1, height: 54, borderRadius: 12, backgroundColor: '#F1EFEB', alignItems: 'center', justifyContent: 'center' },
});

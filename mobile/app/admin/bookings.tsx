import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { AdminHeader, AdminScreen, Tag } from '../../src/admin';
import { api, errorMessage } from '../../src/api';
import { cash, shortDates } from '../../src/business';
import { STATUS } from '../../src/format';
import type { AdminBookingRow } from '../../src/types';
import { C, Empty, ErrorState, PressableScale, Skeleton, T, smooth } from '../../src/ui';

export default function AdminBookings() {
  const [q, setQ] = useState('');
  const [rows, setRows] = useState<AdminBookingRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const load = useCallback(async (text: string) => {
    setError(null);
    try {
      const r = await api.admin.bookings(text.trim());
      smooth();
      setRows(r);
    } catch (e) {
      setError(errorMessage(e));
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load(q);
      // Reload with the current search when coming back from a booking.
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [load]),
  );

  // Search a moment after typing stops.
  useEffect(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => load(q), 350);
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, [q, load]);

  return (
    <AdminScreen>
      <AdminHeader title="Bookings" sub="Look up any booking, decide refunds" onBack={() => router.navigate('/admin/more' as never)} />
      <View style={{ padding: 20, gap: 14 }}>
        <View style={styles.search}>
          <Ionicons name="search" size={18} color={C.muted} />
          <TextInput
            value={q}
            onChangeText={setQ}
            placeholder="Booking ref, guest or place"
            placeholderTextColor={C.slate}
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="search"
            style={styles.input}
            accessibilityLabel="Search bookings"
          />
          {q ? (
            <PressableScale onPress={() => setQ('')} accessibilityRole="button" accessibilityLabel="Clear search">
              <Ionicons name="close-circle" size={18} color={C.slate} />
            </PressableScale>
          ) : null}
        </View>

        {error && !rows ? (
          <ErrorState message={error} onRetry={() => load(q)} />
        ) : !rows ? (
          <Skeleton style={{ height: 300 }} />
        ) : rows.length === 0 ? (
          <Empty icon="receipt-outline" title="No booking matches" body="Try the booking ref (like RM-5310), the guest's name or the place." />
        ) : (
          <View style={styles.list}>
            {rows.map((b, i) => {
              const s = STATUS[b.status];
              return (
                <PressableScale
                  key={b.id}
                  onPress={() => router.push(`/admin-booking/${b.id}` as never)}
                  accessibilityRole="button"
                  accessibilityLabel={`${b.ref}, ${b.guest}, ${s.label}`}
                  scaleTo={0.99}
                  style={[styles.row, i ? styles.rowLine : null]}
                >
                  <View style={{ flex: 1, gap: 2 }}>
                    <T size={14} weight="700" lines={1}>
                      {b.ref} · {b.guest}
                    </T>
                    <T size={12} color={C.muted} lines={1}>
                      {b.place} · {shortDates(b.check_in, b.check_out)}
                    </T>
                  </View>
                  <View style={{ alignItems: 'flex-end', gap: 4 }}>
                    <T size={14} weight="700">
                      {cash(b.total_cents, b.currency)}
                    </T>
                    <Tag label={b.refund_cents && b.status !== 'refunded' ? 'Part refunded' : s.label} bg={s.bg} ink={s.fg} />
                  </View>
                </PressableScale>
              );
            })}
          </View>
        )}
      </View>
    </AdminScreen>
  );
}

const styles = StyleSheet.create({
  search: {
    height: 50,
    paddingHorizontal: 14,
    borderRadius: 16,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: C.line,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  input: { flex: 1, fontSize: 15, color: C.ink },
  list: { borderRadius: 20, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: C.line, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 12 },
  rowLine: { borderTopWidth: 1, borderTopColor: '#F1F5F9' },
});

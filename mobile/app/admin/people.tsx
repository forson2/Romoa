import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { AdminBack, AdminScreen, Avatar, Empty, O, OCard, OSeg, Tag, oShadow } from '../../src/admin';
import { api, errorMessage } from '../../src/api';
import type { AdminPersonRow, PeopleTab } from '../../src/types';
import { ErrorState, FadeIn, PressableScale, Skeleton, T, smooth } from '../../src/ui';

function tag(p: AdminPersonRow): { label: string; tone: 'red' | 'amber' | 'green' | 'grey' } {
  if (p.suspended) return { label: 'Suspended', tone: 'red' };
  if (p.reports) return { label: `${p.reports} ${p.reports === 1 ? 'report' : 'reports'}`, tone: 'amber' };
  if (p.warned) return { label: 'Warned', tone: 'amber' };
  return { label: p.role === 'business' ? 'Business' : 'Traveller', tone: 'grey' };
}

export default function People() {
  const [tab, setTab] = useState<PeopleTab>('travellers');
  const [q, setQ] = useState('');
  const [rows, setRows] = useState<AdminPersonRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const load = useCallback(async (t: PeopleTab, query: string) => {
    setError(null);
    try {
      const r = await api.admin.people(t, query);
      smooth();
      setRows(r);
    } catch (e) {
      setError(errorMessage(e));
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load(tab, q);
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [load, tab]),
  );

  useEffect(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => load(tab, q), 300);
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);

  return (
    <AdminScreen>
      <AdminBack title="People" sub="Look up any traveller or business account" onBack={() => router.navigate('/admin/more' as never)} />
      <View style={{ padding: 20, gap: 16 }}>
        <View style={[styles.search, oShadow]}>
          <Ionicons name="search" size={18} color={O.muted} />
          <TextInput
            value={q}
            onChangeText={setQ}
            placeholder="Name, email, phone or business"
            placeholderTextColor={O.faint}
            accessibilityLabel="Search people"
            autoCapitalize="none"
            style={{ flex: 1, fontSize: 15, color: O.ink }}
          />
        </View>
        {q.trim() ? null : (
          <OSeg
            options={[
              { key: 'travellers', label: 'Travellers' },
              { key: 'business', label: 'Businesses' },
              { key: 'flagged', label: 'Flagged' },
            ]}
            value={tab}
            onChange={(t) => {
              setTab(t);
              setRows(null);
              load(t, '');
            }}
          />
        )}
        {error && !rows ? (
          <ErrorState message={error} onRetry={() => load(tab, q)} />
        ) : !rows ? (
          <Skeleton style={{ height: 220 }} />
        ) : rows.length === 0 ? (
          <Empty icon="people" text={q.trim() ? 'Nobody matches.' : tab === 'flagged' ? 'Nobody is flagged.' : 'No accounts yet.'} />
        ) : (
          <OCard style={{ paddingHorizontal: 16, paddingVertical: 4 }}>
            {rows.map((p, i) => {
              const tg = tag(p);
              return (
                <FadeIn key={p.id} index={i}>
                  <PressableScale
                    onPress={() => router.push(`/admin-person/${p.id}` as never)}
                    scaleTo={0.98}
                    accessibilityRole="button"
                    accessibilityLabel={p.name}
                    style={[styles.row, i ? styles.line : null]}
                  >
                    <Avatar name={p.name} size={42} tone={p.suspended ? 'red' : p.role === 'business' ? 'amber' : 'blue'} />
                    <View style={{ flex: 1, gap: 1 }}>
                      <T size={15} weight="700" lines={1}>
                        {p.name}
                      </T>
                      <T size={12} color={O.muted} lines={1}>
                        {p.role === 'business' && p.business_name ? `${p.business_name} · ` : ''}
                        {p.email}
                      </T>
                      <T size={12} color={O.muted}>
                        {p.bookings} {p.bookings === 1 ? 'booking' : 'bookings'}
                        {p.city ? ` · ${p.city}` : ''}
                      </T>
                    </View>
                    <Tag label={tg.label} tone={tg.tone} />
                  </PressableScale>
                </FadeIn>
              );
            })}
          </OCard>
        )}
      </View>
    </AdminScreen>
  );
}

const styles = StyleSheet.create({
  search: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 52, paddingHorizontal: 16, borderRadius: 999, backgroundColor: O.white },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  line: { borderTopWidth: 1, borderTopColor: O.line },
});

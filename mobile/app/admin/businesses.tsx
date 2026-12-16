import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AdminHeader, AdminScreen, OButton, OSeg, Tag, useAdminCounts } from '../../src/admin';
import { api, errorMessage } from '../../src/api';
import { KIND } from '../../src/format';
import type { AdminBizRow, AdminBizTab } from '../../src/types';
import { C, Empty, ErrorState, FadeIn, PressableScale, Skeleton, T, smooth } from '../../src/ui';

const TAG: Record<AdminBizTab, { label: string; bg: string; ink: string }> = {
  waiting: { label: 'Waiting', bg: '#FEF3C7', ink: '#92400E' },
  live: { label: 'Live', bg: '#DCFCE7', ink: '#14532D' },
  suspended: { label: 'Suspended', bg: '#FEE2E2', ink: '#991B1B' },
};
const COLORS = ['#0E7490', '#B45309', '#6D28D9', '#0EA5E9', '#15803D', '#BE185D'];

function waitText(b: AdminBizRow): { text: string; urgent: boolean } {
  if (b.status === 'pending_review') {
    const h = b.waiting_hours ?? 0;
    return { text: h >= 48 ? `Waiting ${Math.floor(h / 24)} days` : `Waiting ${Math.max(1, h)} h`, urgent: h >= 48 };
  }
  if (b.status === 'suspended') return { text: `${b.reports} reports · ${b.bookings} bookings`, urgent: false };
  return { text: `${b.bookings} bookings${b.reports ? ` · ${b.reports} reports` : ''}`, urgent: b.reports > 0 };
}

export default function AdminBusinesses() {
  const counts = useAdminCounts();
  const [tab, setTab] = useState<AdminBizTab>('waiting');
  const [data, setData] = useState<{ counts: Record<AdminBizTab, number>; items: AdminBizRow[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async (t: AdminBizTab) => {
    setError(null);
    try {
      const d = await api.admin.businesses(t);
      smooth();
      setData(d);
    } catch (e) {
      setError(errorMessage(e));
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load(tab);
      counts.refresh();
    }, [load, tab, counts.refresh]),
  );

  return (
    <AdminScreen
      refreshing={refreshing}
      onRefresh={async () => {
        setRefreshing(true);
        await load(tab);
        setRefreshing(false);
      }}
    >
      <AdminHeader title="Places" sub="Check new places before travellers can book them" />
      <View style={{ padding: 20, gap: 14 }}>
        <OButton tone="soft" icon="pulse" label="Place health · scores for every live place" onPress={() => router.navigate('/admin/health' as never)} />
        <OSeg
          options={(['waiting', 'live', 'suspended'] as AdminBizTab[]).map((k) => ({
            key: k,
            label: `${k === 'waiting' ? 'To check' : TAG[k].label}${data ? ` · ${data.counts[k]}` : ''}`,
          }))}
          value={tab}
          onChange={(t) => {
            setTab(t);
            setData((d) => (d ? { ...d, items: [] } : d));
            load(t);
          }}
        />
        {error && !data ? (
          <ErrorState message={error} onRetry={() => load(tab)} />
        ) : !data ? (
          <>
            <Skeleton style={{ height: 80 }} />
            <Skeleton style={{ height: 80 }} />
          </>
        ) : data.items.length === 0 ? (
          <Empty
            icon={tab === 'waiting' ? 'checkmark-done-circle-outline' : 'storefront-outline'}
            title={tab === 'waiting' ? 'Nothing to check' : 'None here'}
            body={tab === 'waiting' ? 'New businesses show up here when they send their listing for checking.' : 'No businesses in this list.'}
          />
        ) : (
          data.items.map((b, i) => {
            const w = waitText(b);
            const t = TAG[tab];
            return (
              <FadeIn key={b.id} index={Math.min(i, 6)}>
                <PressableScale
                  onPress={() => router.push(`/admin-business/${b.id}` as never)}
                  accessibilityRole="button"
                  accessibilityLabel={`${b.name}, ${t.label}`}
                  scaleTo={0.98}
                  style={styles.card}
                >
                  <View style={[styles.logo, { backgroundColor: COLORS[b.name.length % COLORS.length] }]}>
                    <T size={16} weight="700" color="#FFFFFF">
                      {b.name
                        .split(/\s+/)
                        .slice(0, 2)
                        .map((s) => s[0])
                        .join('')
                        .toUpperCase()}
                    </T>
                  </View>
                  <View style={{ flex: 1, gap: 2 }}>
                    <T size={15} weight="700" lines={1}>
                      {b.name}
                    </T>
                    <T size={12} color={C.muted} lines={1}>
                      {KIND[b.kind] ?? b.kind} · {b.city ?? 'No city'} · {b.owner_name}
                    </T>
                    <T size={12} weight="700" color={w.urgent ? C.redDark : C.faint}>
                      {w.text}
                    </T>
                  </View>
                  <View style={{ alignItems: 'flex-end', gap: 6 }}>
                    <Tag label={t.label} bg={t.bg} ink={t.ink} />
                    <Ionicons name="chevron-forward" size={18} color={C.slate} />
                  </View>
                </PressableScale>
              </FadeIn>
            );
          })
        )}
      </View>
    </AdminScreen>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderRadius: 20,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  logo: { width: 52, height: 52, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
});

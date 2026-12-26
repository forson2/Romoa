import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AdminScreen, AdminTop, Avatar, Empty, O, OCard, OSeg, Tag, blueShadow, useAdminCounts, usd, when } from '../../src/admin';
import { cash } from '../../src/business';
import { api, errorMessage } from '../../src/api';
import { REASON } from '../../src/disputes';
import type { AdminDisputeRow } from '../../src/types';
import { ErrorState, FadeIn, PressableScale, Skeleton, T, smooth } from '../../src/ui';

type Tab = 'open' | 'decided';

function state(d: AdminDisputeRow): string {
  if (d.status === 'answered') return 'Both sides have answered · ready to decide';
  if (d.status === 'open') return 'Waiting for the place to answer';
  if (d.status === 'withdrawn') return 'The guest withdrew it';
  return d.refund_cents ? `Decided · ${cash(d.refund_cents, d.currency ?? 'USD')} back to the guest` : 'Decided · no refund';
}

export default function Disputes() {
  const counts = useAdminCounts();
  const [tab, setTab] = useState<Tab>('open');
  const [data, setData] = useState<{ held_cents: number; open: number; decided: number; items: AdminDisputeRow[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async (t: Tab) => {
    setError(null);
    try {
      const d = await api.admin.disputes(t);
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
      <AdminTop kicker="DECISIONS" title="Disputes" sub="Guest and place disagree. Romoa holds the money until you decide." />
      <View style={{ padding: 20, gap: 16 }}>
        <View style={[styles.held, blueShadow]}>
          <T size={12} weight="700" color="rgba(255,255,255,0.85)" style={{ letterSpacing: 0.4 }}>
            HELD WHILE YOU DECIDE
          </T>
          <T size={34} weight="700" color={O.white} style={{ fontWeight: '800', letterSpacing: -0.8, lineHeight: 40 }}>
            {usd(data?.held_cents ?? 0)}
          </T>
          <T size={13} color="rgba(255,255,255,0.85)">
            The places are not paid for these bookings until you decide.
          </T>
        </View>
        <OSeg
          options={[
            { key: 'open', label: `Open ${data?.open ?? ''}`.trim() },
            { key: 'decided', label: `Decided ${data?.decided ?? ''}`.trim() },
          ]}
          value={tab}
          onChange={(t) => {
            setTab(t);
            setData(null);
            load(t);
          }}
        />
        {error && !data ? (
          <ErrorState message={error} onRetry={() => load(tab)} />
        ) : !data ? (
          <Skeleton style={{ height: 120 }} />
        ) : data.items.length === 0 ? (
          <Empty icon="checkmark-circle" text={tab === 'open' ? 'Nothing here right now.' : 'No decided disputes yet.'} />
        ) : (
          data.items.map((d, i) => (
            <FadeIn key={d.id} index={i}>
              <PressableScale
                onPress={() => router.push(`/admin-dispute/${d.id}` as never)}
                scaleTo={0.98}
                accessibilityRole="button"
                accessibilityLabel={`${d.guest} versus ${d.place}`}
              >
                <OCard style={{ padding: 16, gap: 12 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                    <View style={{ flexDirection: 'row' }}>
                      <Avatar name={d.guest} size={40} tone="blue" />
                      <View style={{ marginLeft: -12, borderRadius: 22, borderWidth: 2, borderColor: O.white }}>
                        <Avatar name={d.place} size={40} tone="amber" />
                      </View>
                    </View>
                    <View style={{ flex: 1, gap: 1 }}>
                      <T size={15} weight="700" lines={1}>
                        {d.guest.split(' ')[0]} vs {d.place}
                      </T>
                      <T size={12} color={O.muted}>
                        {d.ref} · opened {when(d.created_at).toLowerCase()}
                      </T>
                    </View>
                    <T size={16} weight="700">
                      {cash(d.held_cents, d.currency ?? 'USD')}
                    </T>
                  </View>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <Tag label={REASON[d.reason]} tone={d.reason === 'unsafe' ? 'red' : 'amber'} />
                    <T size={12} color={d.status === 'answered' ? O.green : O.muted} weight="600" style={{ flex: 1 }} lines={1}>
                      {state(d)}
                    </T>
                  </View>
                </OCard>
              </PressableScale>
            </FadeIn>
          ))
        )}
      </View>
    </AdminScreen>
  );
}

const styles = StyleSheet.create({
  held: { borderRadius: 24, backgroundColor: O.blue, padding: 18, gap: 4 },
});

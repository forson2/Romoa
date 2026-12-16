import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AdminBack, AdminScreen, Bar, O, OCard, OSeg } from '../../src/admin';
import { api, errorMessage } from '../../src/api';
import { NEEDS } from '../../src/format';
import type { AdminAnalytics } from '../../src/types';
import { ErrorState, FadeIn, Skeleton, T, smooth } from '../../src/ui';

type Days = '7' | '30' | '90';
const needLabel = (k: string) => NEEDS.find((n) => n.key === k)?.label ?? k;

export default function Analytics() {
  const [days, setDays] = useState<Days>('30');
  const [data, setData] = useState<AdminAnalytics | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (d: Days) => {
    setError(null);
    try {
      const a = await api.admin.analytics(Number(d) as 7 | 30 | 90);
      smooth();
      setData(a);
    } catch (e) {
      setError(errorMessage(e));
    }
  }, []);
  useFocusEffect(
    useCallback(() => {
      load(days);
    }, [load, days]),
  );

  const maxSign = data ? Math.max(1, ...data.signups.map((s) => s.travellers + s.businesses)) : 1;
  const top = data?.funnel[0]?.n || 1;

  return (
    <AdminScreen>
      <AdminBack title="Analytics" sub="Travellers, places and what people look for" onBack={() => router.navigate('/admin/more' as never)} />
      <View style={{ padding: 20, gap: 16 }}>
        <OSeg
          options={[
            { key: '7', label: '7 days' },
            { key: '30', label: '30 days' },
            { key: '90', label: '3 months' },
          ]}
          value={days}
          onChange={(d) => {
            setDays(d);
            load(d);
          }}
        />
        {error && !data ? (
          <ErrorState message={error} onRetry={() => load(days)} />
        ) : !data ? (
          <Skeleton style={{ height: 300 }} />
        ) : (
          <>
            <FadeIn style={{ flexDirection: 'row', gap: 8 }}>
              {data.heads.map((h) => (
                <OCard key={h.label} style={styles.head}>
                  <T size={12} color={O.muted}>
                    {h.label}
                  </T>
                  <T size={26} weight="700" style={{ fontWeight: '800' }} lines={1}>
                    {h.value}
                  </T>
                  <T size={11} weight="600" color={O.green} lines={2}>
                    {h.note}
                  </T>
                </OCard>
              ))}
            </FadeIn>

            <FadeIn index={1}>
              <OCard style={{ padding: 18, gap: 12 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                  <T size={16} weight="700" style={{ flex: 1 }}>
                    New sign-ups
                  </T>
                  <Key color={O.blue} label="Travellers" />
                  <Key color={O.amber} label="Businesses" />
                </View>
                <View style={styles.chart} accessibilityLabel={`${data.signups.reduce((n, s) => n + s.travellers, 0)} travellers and ${data.signups.reduce((n, s) => n + s.businesses, 0)} businesses signed up`}>
                  {data.signups.map((s) => (
                    <View key={s.label} style={styles.col}>
                      <View style={{ height: Math.round((s.businesses / maxSign) * 110), backgroundColor: O.amber, borderTopLeftRadius: 3, borderTopRightRadius: 3 }} />
                      <View style={{ height: Math.max(2, Math.round((s.travellers / maxSign) * 110)), backgroundColor: O.blue }} />
                    </View>
                  ))}
                </View>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                  <T size={11} color={O.muted}>
                    {data.signups[0]?.label}
                  </T>
                  <T size={11} color={O.muted}>
                    today
                  </T>
                </View>
              </OCard>
            </FadeIn>

            <FadeIn index={2}>
              <OCard style={{ padding: 18, gap: 10 }}>
                <T size={16} weight="700">
                  From signing up to booking
                </T>
                <T size={12} color={O.muted}>
                  Travellers who joined in this period
                </T>
                {data.funnel.map((f, i) => (
                  <View key={f.label} style={{ gap: 5 }}>
                    <View style={{ flexDirection: 'row' }}>
                      <T size={13} style={{ flex: 1 }}>
                        {f.label}
                      </T>
                      <T size={13} weight="700">
                        {f.n} <T size={12} color={O.muted}>{i ? `${Math.round((f.n / top) * 100)}%` : ''}</T>
                      </T>
                    </View>
                    <Bar pct={(f.n / top) * 100} height={22} color={i === data.funnel.length - 1 ? O.green : O.blue} />
                  </View>
                ))}
              </OCard>
            </FadeIn>

            <FadeIn index={3} style={{ flexDirection: 'row', gap: 10 }}>
              <OCard style={styles.head}>
                <T size={12} color={O.muted}>
                  Book again
                </T>
                <T size={26} weight="700" style={{ fontWeight: '800' }}>
                  {data.repeat_pct == null ? '–' : `${data.repeat_pct}%`}
                </T>
                <T size={11} color={O.muted}>
                  of travellers who booked
                </T>
              </OCard>
              <OCard style={styles.head}>
                <T size={12} color={O.muted}>
                  Cancelled or refunded
                </T>
                <T size={26} weight="700" style={{ fontWeight: '800' }}>
                  {data.cancel_pct == null ? '–' : `${data.cancel_pct}%`}
                </T>
                <T size={11} color={O.muted}>
                  of bookings in this period
                </T>
              </OCard>
            </FadeIn>

            <FadeIn index={4}>
              <Ranked
                title="What travellers need"
                sub={`${data.travellers_with_needs} travellers told us what matters to them`}
                rows={data.needs.map((n) => ({ label: needLabel(n.label), n: n.n }))}
              />
            </FadeIn>
            <FadeIn index={5}>
              <Ranked title="Where people book" sub="Paid bookings in this period" rows={data.destinations} empty="No bookings in this period." />
            </FadeIn>
            <FadeIn index={6}>
              <Ranked title="Most wanted destinations" sub="Saved or waiting for it to open" rows={data.saved} />
            </FadeIn>
          </>
        )}
      </View>
    </AdminScreen>
  );
}

function Key({ color, label }: { color: string; label: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, marginLeft: 10 }}>
      <View style={{ width: 12, height: 4, borderRadius: 2, backgroundColor: color }} />
      <T size={11} color={O.muted}>
        {label}
      </T>
    </View>
  );
}

function Ranked({ title, sub, rows, empty }: { title: string; sub: string; rows: { label: string; n: number }[]; empty?: string }) {
  const max = Math.max(1, ...rows.map((r) => r.n));
  return (
    <OCard style={{ padding: 18, gap: 10 }}>
      <View>
        <T size={16} weight="700">
          {title}
        </T>
        <T size={12} color={O.muted}>
          {sub}
        </T>
      </View>
      {rows.length === 0 ? (
        <T size={13} color={O.muted}>
          {empty ?? 'Nothing yet.'}
        </T>
      ) : (
        rows.map((r) => (
          <View key={r.label} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <T size={13} style={{ width: 120 }} lines={1}>
              {r.label}
            </T>
            <Bar pct={(r.n / max) * 100} height={10} />
            <T size={13} weight="700" style={{ width: 36, textAlign: 'right' }}>
              {r.n}
            </T>
          </View>
        ))
      )}
    </OCard>
  );
}

const styles = StyleSheet.create({
  head: { flex: 1, padding: 12, gap: 2 },
  chart: { flexDirection: 'row', alignItems: 'flex-end', height: 120, gap: 2 },
  col: { flex: 1, justifyContent: 'flex-end' },
});

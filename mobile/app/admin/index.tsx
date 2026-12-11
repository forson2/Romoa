import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AdminHeader, useAdminCounts, usd, when } from '../../src/admin';
import { api, errorMessage } from '../../src/api';
import { useAuth } from '../../src/auth';
import type { AdminOverview, AdminRange } from '../../src/types';
import { C, Card, ErrorState, FadeIn, type IconName, PressableScale, Screen, Segmented, Skeleton, T, smooth } from '../../src/ui';

const RANGE_LABEL: Record<AdminRange, string> = { today: 'yesterday', week: 'last week', month: 'the 4 weeks before' };

function change(now: number, before: number, range: AdminRange): { text: string; ink: string } {
  if (before === 0) return { text: now ? 'New this period' : 'No bookings yet', ink: C.faint };
  const pct = Math.round(((now - before) / before) * 100);
  return { text: `${pct >= 0 ? '+' : ''}${pct}% vs ${RANGE_LABEL[range]}`, ink: pct >= 0 ? C.green : C.red };
}

const payday = (iso: string) => new Date(`${iso}T00:00:00`).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'short' });

export default function AdminHome() {
  const { user } = useAuth();
  const counts = useAdminCounts();
  const [range, setRange] = useState<AdminRange>('week');
  const [data, setData] = useState<AdminOverview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async (r: AdminRange) => {
    setError(null);
    try {
      const o = await api.admin.overview(r);
      smooth();
      setData(o);
    } catch (e) {
      setError(errorMessage(e));
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load(range);
      counts.refresh();
    }, [load, range, counts.refresh]),
  );

  const refresh = async () => {
    setRefreshing(true);
    await load(range);
    counts.refresh();
    setRefreshing(false);
  };

  const first = user?.full_name.split(' ')[0] ?? '';
  const todo: { n: string; label: string; note: string; icon: IconName; go: string; bg: string; ink: string; sub: string }[] = data
    ? [
        {
          n: String(data.todo.waiting),
          label: data.todo.waiting === 1 ? 'Business to check' : 'Businesses to check',
          note:
            data.todo.oldest_wait_hours == null
              ? 'Nothing waiting'
              : `Oldest waiting ${data.todo.oldest_wait_hours >= 48 ? `${Math.floor(data.todo.oldest_wait_hours / 24)} days` : `${data.todo.oldest_wait_hours} h`}`,
          icon: 'storefront',
          go: '/admin/businesses',
          bg: C.primary,
          ink: '#FFFFFF',
          sub: '#BFDBFE',
        },
        {
          n: String(data.todo.reports),
          label: data.todo.reports === 1 ? 'Open report' : 'Open reports',
          note: data.todo.report_note ? `Latest: “${data.todo.report_note}”` : 'All clear',
          icon: 'flag',
          go: '/admin/reports',
          bg: '#FEF2F2',
          ink: '#991B1B',
          sub: '#B91C1C',
        },
        {
          n: usd(data.todo.payouts_cents),
          label: `Payouts ${payday(data.todo.payday)}`,
          note: data.todo.payouts_count ? `To ${data.todo.payouts_count} ${data.todo.payouts_count === 1 ? 'business' : 'businesses'}` : 'Nothing left to send',
          icon: 'wallet',
          go: '/admin/more',
          bg: '#DCFCE7',
          ink: '#14532D',
          sub: '#15803D',
        },
      ]
    : [];

  const max = data ? Math.max(1, ...data.bars.map((b) => b.n)) : 1;
  const topPlace = data ? Math.max(1, ...data.places.map((p) => p.n)) : 1;
  const c = data ? change(data.stats.bookings, data.stats.bookings_prev, range) : null;

  return (
    <Screen padTop={false} refreshing={refreshing} onRefresh={refresh}>
      <AdminHeader title={`Hi ${first}`} sub={`Romoa admin · ${user?.admin_level === 'owner' ? 'Owner' : 'Support'}`} />

      {error && !data ? (
        <ErrorState message={error} onRetry={() => load(range)} />
      ) : !data ? (
        <View style={{ padding: 20, gap: 12 }}>
          <Skeleton style={{ height: 96 }} />
          <Skeleton style={{ height: 96 }} />
          <Skeleton style={{ height: 220 }} />
        </View>
      ) : (
        <View style={{ padding: 20, gap: 18 }}>
          <FadeIn style={{ gap: 10 }}>
            <T size={13} weight="700" color={C.faint}>
              TO DO
            </T>
            {todo.map((t) => (
              <PressableScale
                key={t.label}
                onPress={() => router.navigate(t.go as never)}
                accessibilityRole="button"
                accessibilityLabel={`${t.n} ${t.label}`}
                scaleTo={0.98}
                style={[styles.todo, { backgroundColor: t.bg }]}
              >
                <Ionicons name={t.icon} size={22} color={t.ink} />
                <View style={{ flex: 1, gap: 1 }}>
                  <T size={16} weight="700" color={t.ink}>
                    {t.n} · {t.label}
                  </T>
                  <T size={13} color={t.sub} lines={1}>
                    {t.note}
                  </T>
                </View>
                <Ionicons name="chevron-forward" size={18} color={t.sub} />
              </PressableScale>
            ))}
          </FadeIn>

          <FadeIn index={1} style={{ gap: 12 }}>
            <Segmented
              options={[
                { key: 'today', label: 'Today' },
                { key: 'week', label: 'Week' },
                { key: 'month', label: '4 weeks' },
              ]}
              value={range}
              onChange={(r) => {
                setRange(r);
                load(r);
              }}
            />
            <View style={styles.grid}>
              <Stat label="Paid bookings" value={String(data.stats.bookings)} note={c?.text ?? ''} ink={c?.ink ?? C.faint} />
              <Stat label="Paid by travellers" value={usd(data.stats.paid_cents)} note="Held until check-in" />
              <Stat label="Romoa fees" value={usd(data.stats.fee_cents)} note={`Fee is ${data.fee_percent}%`} />
              <Stat
                label="New sign-ups"
                value={String(data.stats.travellers + data.stats.businesses)}
                note={`${data.stats.travellers} travellers · ${data.stats.businesses} businesses`}
              />
            </View>
          </FadeIn>

          <FadeIn index={2}>
            <Card style={{ padding: 16, gap: 12 }}>
              <T size={15} weight="700">
                Paid bookings
              </T>
              <View style={styles.bars} accessibilityLabel={data.bars.map((b) => `${b.label}: ${b.n}`).join(', ')}>
                {data.bars.map((b, i) => (
                  <View key={b.label} style={{ flex: 1, alignItems: 'center', gap: 6 }}>
                    <T size={11} weight="700" color={C.faint}>
                      {b.n || ''}
                    </T>
                    <View
                      style={{
                        width: '70%',
                        height: Math.max(6, Math.round((b.n / max) * 96)),
                        borderRadius: 6,
                        backgroundColor: i === data.bars.length - 1 ? C.primary : '#BFDBFE',
                      }}
                    />
                    <T size={11} color={C.faint} lines={1}>
                      {b.label}
                    </T>
                  </View>
                ))}
              </View>
            </Card>
          </FadeIn>

          {data.places.length ? (
            <FadeIn index={3}>
              <Card style={{ padding: 16, gap: 10 }}>
                <T size={15} weight="700">
                  Where people book
                </T>
                {data.places.map((p) => (
                  <View key={p.name} style={{ gap: 4 }}>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                      <T size={14} weight="600">
                        {p.name}
                      </T>
                      <T size={14} weight="700">
                        {p.n}
                      </T>
                    </View>
                    <View style={styles.track}>
                      <View style={[styles.fill, { width: `${Math.round((p.n / topPlace) * 100)}%` }]} />
                    </View>
                  </View>
                ))}
              </Card>
            </FadeIn>
          ) : null}

          <FadeIn index={4}>
            <Card style={{ padding: 16, gap: 4 }}>
              <T size={15} weight="700" style={{ marginBottom: 6 }}>
                What admins did
              </T>
              {data.activity.length === 0 ? (
                <T size={14} color={C.muted}>
                  Nothing yet.
                </T>
              ) : (
                data.activity.map((a, i) => (
                  <View key={`${a.at}${i}`} style={styles.act}>
                    <View style={[styles.who, { backgroundColor: a.mine ? '#0F172A' : '#0E7490' }]}>
                      <T size={12} weight="700" color="#FFFFFF">
                        {a.who.slice(0, 1).toUpperCase()}
                      </T>
                    </View>
                    <T size={13} style={{ flex: 1 }} lines={2}>
                      {a.mine ? `You · ${a.text}` : `${a.who} · ${a.text}`}
                    </T>
                    <T size={11} color={C.faint}>
                      {when(a.at)}
                    </T>
                  </View>
                ))
              )}
            </Card>
          </FadeIn>
        </View>
      )}
    </Screen>
  );
}

function Stat({ label, value, note, ink = C.faint }: { label: string; value: string; note: string; ink?: string }) {
  return (
    <Card style={styles.stat}>
      <T size={12} weight="700" color={C.faint}>
        {label}
      </T>
      <T size={22} weight="700" lines={1}>
        {value}
      </T>
      <T size={11} weight="600" color={ink} lines={2}>
        {note}
      </T>
    </Card>
  );
}

const styles = StyleSheet.create({
  todo: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 20 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  stat: { width: '48%', flexGrow: 1, padding: 14, gap: 2 },
  bars: { flexDirection: 'row', alignItems: 'flex-end', height: 140 },
  track: { height: 8, borderRadius: 4, backgroundColor: '#EFF6FF', overflow: 'hidden' },
  fill: { height: 8, borderRadius: 4, backgroundColor: C.primary },
  act: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8, borderTopWidth: 1, borderTopColor: '#F1F5F9' },
  who: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
});

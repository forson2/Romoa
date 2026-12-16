import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import {
  AdminScreen,
  AdminTop,
  Bar,
  IconTile,
  O,
  OButton,
  OCard,
  OTitle,
  type Tone,
  TONE,
  blueShadow,
  minutes,
  scoreTone,
  useAdminCounts,
  usd,
} from '../../src/admin';
import { api, errorMessage } from '../../src/api';
import { useAuth } from '../../src/auth';
import type { AdminToday } from '../../src/types';
import { ErrorState, FadeIn, type IconName, PressableScale, Skeleton, T, smooth } from '../../src/ui';

const greeting = () => {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
};
const go = (path: string) => router.navigate(path as never);
const weekday = (iso: string) => new Date(`${iso}T00:00:00`).toLocaleDateString('en-GB', { weekday: 'long' });

export default function AdminHome() {
  const { user } = useAuth();
  const counts = useAdminCounts();
  const [data, setData] = useState<AdminToday | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    try {
      const t = await api.admin.today();
      smooth();
      setData(t);
    } catch (e) {
      setError(errorMessage(e));
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
      counts.refresh();
    }, [load, counts.refresh]),
  );

  const first = user?.full_name.split(' ')[0] ?? '';

  return (
    <AdminScreen
      refreshing={refreshing}
      onRefresh={async () => {
        setRefreshing(true);
        await load();
        counts.refresh();
        setRefreshing(false);
      }}
    >
      <AdminTop />
      {error && !data ? (
        <ErrorState message={error} onRetry={load} />
      ) : !data ? (
        <View style={{ padding: 20, gap: 14 }}>
          <Skeleton style={{ height: 290, borderRadius: 28 }} />
          <Skeleton style={{ height: 150 }} />
          <Skeleton style={{ height: 150 }} />
        </View>
      ) : (
        <View style={{ padding: 20, gap: 22 }}>
          <FadeIn>
            <View style={[styles.banner, blueShadow]}>
              <View style={styles.bubble} />
              <View style={styles.hello}>
                <Ionicons name="sunny-outline" size={14} color={O.white} />
                <T size={12} weight="700" color={O.white}>
                  {greeting()}, {first}
                </T>
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                <View style={{ flex: 1, gap: 2 }}>
                  <T size={14} weight="600" color="rgba(255,255,255,0.85)">
                    Romoa is holding
                  </T>
                  <T size={38} weight="700" color={O.white} style={{ fontWeight: '800', letterSpacing: -1, lineHeight: 44 }} lines={1}>
                    {usd(data.holding_cents)}
                  </T>
                  <T size={13} color="rgba(255,255,255,0.85)">
                    for {data.holding_count} {data.holding_count === 1 ? 'trip' : 'trips'} · next payout {weekday(data.payday)}
                  </T>
                </View>
                <View style={styles.ring} accessibilityLabel={`${data.to_places_pct} percent goes to the places`}>
                  <T size={16} weight="700" color={O.white}>
                    {data.to_places_pct}%
                  </T>
                </View>
              </View>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <View style={styles.box}>
                  <T size={11} color="rgba(255,255,255,0.8)">
                    Romoa's share
                  </T>
                  <T size={17} weight="700" color={O.white}>
                    {usd(data.fee_cents)}
                  </T>
                </View>
                <View style={styles.box}>
                  <T size={11} color="rgba(255,255,255,0.8)">
                    On hold
                  </T>
                  <T size={17} weight="700" color={O.white}>
                    {usd(data.on_hold_cents)}
                  </T>
                </View>
              </View>
              <PressableScale onPress={() => go('/admin/money')} accessibilityRole="button" style={styles.whiteBtn}>
                <T size={15} weight="700" color={O.blue}>
                  See where it goes
                </T>
                <Ionicons name="arrow-forward" size={17} color={O.blue} />
              </PressableScale>
            </View>
          </FadeIn>

          <FadeIn index={1} style={{ gap: 12 }}>
            <OTitle title="Tools" action="See all" onAction={() => go('/admin/more')} />
            <View style={styles.grid}>
              <Tool icon="stats-chart" title="Analytics" sub={`${data.travellers.toLocaleString('en-US')} travellers`} to="/admin/analytics" />
              <Tool
                icon="location"
                title="Destinations"
                sub={`${data.destinations} live${data.drafts ? ` · ${data.drafts} draft${data.drafts === 1 ? '' : 's'}` : ''}`}
                to="/admin/destinations"
              />
              <Tool icon="people" title="People" sub={data.flagged ? `${data.flagged} flagged` : 'Look up anyone'} to="/admin/people" />
              <Tool icon="megaphone" title="Travel alerts" sub={data.last_alert ? `last: ${data.last_alert}` : 'Tell a whole city'} to="/admin/alerts" />
            </View>
          </FadeIn>

          <FadeIn index={2} style={{ gap: 12 }}>
            <OTitle title="Needs you" action="See all" onAction={() => go('/admin/disputes')} />
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -20 }} contentContainerStyle={styles.needs}>
              <Need n={data.disputes} label={data.disputes === 1 ? 'Dispute' : 'Disputes'} icon="scale" tone="red"
                sub={data.disputes ? `${usd(data.disputes_held_cents)} held` : 'All settled'} to="/admin/disputes" />
              <Need n={data.reports} label="Safety" icon="shield" tone="red" sub={data.report_age ? `${data.report_age} ago` : 'No reports'} to="/admin/reports" />
              <Need n={data.waiting} label="To check" icon="storefront" tone="blue"
                sub={data.oldest_wait_hours == null ? 'Nothing waiting' : `oldest ${data.oldest_wait_hours >= 48 ? `${Math.floor(data.oldest_wait_hours / 24)} days` : `${data.oldest_wait_hours} h`}`}
                to="/admin/businesses" />
              <Need n={data.help_open} label="Help" icon="chatbubbles" tone="blue"
                sub={data.first_reply_minutes == null ? 'No questions yet' : `first reply ${minutes(data.first_reply_minutes)}`} to="/admin/help" />
            </ScrollView>
          </FadeIn>

          {data.top_dispute ? (
            <FadeIn index={3} style={{ gap: 12 }}>
              <OCard style={styles.dispute}>
                <IconTile icon="scale" tone="red" size={52} />
                <View style={{ flex: 1, gap: 3 }}>
                  <T size={16} weight="700">
                    {data.top_dispute.title}
                  </T>
                  <T size={13} color={O.muted} lines={2}>
                    “{data.top_dispute.quote}” {data.top_dispute.both_answered ? 'Both sides have answered.' : 'Waiting for the place to answer.'}
                  </T>
                </View>
              </OCard>
              <OButton big icon="scale" label="Decide this dispute" onPress={() => router.push(`/admin-dispute/${data.top_dispute?.id}` as never)} />
            </FadeIn>
          ) : null}

          <FadeIn index={4}>
            <PressableScale onPress={() => go('/admin/health')} scaleTo={0.98} accessibilityRole="button" accessibilityLabel="Place health">
              <OCard style={{ padding: 18, gap: 4 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 6 }}>
                  <IconTile icon="pulse" tone="amber" size={44} />
                  <View style={{ flex: 1 }}>
                    <T size={16} weight="700">
                      Place health
                    </T>
                    <T size={13} color={O.muted}>
                      {data.health_average == null ? 'No live places yet' : `Average ${data.health_average} · these need a look`}
                    </T>
                  </View>
                  <Ionicons name="chevron-forward" size={18} color={O.blue} />
                </View>
                {data.health_low.map((p) => (
                  <View key={p.id} style={styles.health}>
                    <T size={14} weight="600" style={{ flex: 1 }} lines={1}>
                      {p.name}
                    </T>
                    <View style={{ width: 80 }}>
                      <Bar pct={p.score} color={TONE[scoreTone(p.score)][0]} />
                    </View>
                    <T size={15} weight="700" style={{ width: 28, textAlign: 'right' }}>
                      {p.score}
                    </T>
                  </View>
                ))}
              </OCard>
            </PressableScale>
          </FadeIn>
        </View>
      )}
    </AdminScreen>
  );
}

function Tool({ icon, title, sub, to }: { icon: IconName; title: string; sub: string; to: string }) {
  return (
    <PressableScale onPress={() => go(to)} accessibilityRole="button" accessibilityLabel={title} outerStyle={styles.toolOuter} scaleTo={0.97}>
      <OCard style={styles.tool}>
        <IconTile icon={icon} size={42} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <T size={14} weight="700" lines={1}>
            {title}
          </T>
          <T size={12} color={O.muted} lines={2}>
            {sub}
          </T>
        </View>
      </OCard>
    </PressableScale>
  );
}

function Need({ n, label, icon, tone, sub, to }: { n: number; label: string; icon: IconName; tone: Tone; sub: string; to: string }) {
  return (
    <PressableScale onPress={() => go(to)} accessibilityRole="button" accessibilityLabel={`${n} ${label}. ${sub}`} scaleTo={0.97}>
      <OCard style={styles.need}>
        <IconTile icon={icon} tone={n ? tone : 'green'} />
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 6 }}>
          <T size={26} weight="700" style={{ fontWeight: '800' }}>
            {n}
          </T>
          <T size={15} weight="700" lines={1}>
            {label}
          </T>
        </View>
        <T size={12} color={O.muted} lines={1}>
          {sub}
        </T>
      </OCard>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  banner: { borderRadius: 28, backgroundColor: O.blue, padding: 20, gap: 16, overflow: 'hidden' },
  bubble: { position: 'absolute', width: 260, height: 260, borderRadius: 130, right: -90, top: -110, backgroundColor: 'rgba(255,255,255,0.10)' },
  hello: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.18)',
  },
  ring: { width: 72, height: 72, borderRadius: 36, borderWidth: 7, borderColor: 'rgba(255,255,255,0.9)', alignItems: 'center', justifyContent: 'center' },
  box: { flex: 1, padding: 12, borderRadius: 16, backgroundColor: 'rgba(255,255,255,0.16)', gap: 2 },
  whiteBtn: {
    alignSelf: 'flex-start',
    minHeight: 50,
    paddingHorizontal: 20,
    borderRadius: 999,
    backgroundColor: O.white,
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
  },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  toolOuter: { width: '47%', flexGrow: 1 },
  tool: { padding: 14, flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 74 },
  needs: { gap: 12, paddingHorizontal: 20, paddingVertical: 4 },
  need: { width: 140, padding: 16, gap: 8 },
  dispute: { padding: 18, flexDirection: 'row', alignItems: 'center', gap: 14 },
  health: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, borderTopWidth: 1, borderTopColor: O.line },
});

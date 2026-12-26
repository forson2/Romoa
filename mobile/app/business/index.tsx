import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';

import { api, errorMessage } from '../../src/api';
import { cash, useBiz } from '../../src/business';
import { dateRange } from '../../src/kit';
import type { Dashboard } from '../../src/types';
import { ErrorState, FadeIn, type IconName, PressableScale, Screen, Skeleton, smooth, T } from '../../src/ui';
import { H as C } from '../../src/host';

const INK3 = '#7A808C';
const LINE2 = '#F0EEEA';

function greeting(): string {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
}

/** One square of the "rooms booked tonight" bar. It pops in after the card appears. */
function Seg({ on, i }: { on: boolean; i: number }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(v, { toValue: 1, duration: 300, delay: 250 + i * 35, easing: Easing.bezier(0.23, 1, 0.32, 1), useNativeDriver: true }).start();
  }, [v, i]);
  return (
    <Animated.View
      style={[styles.seg, { backgroundColor: on ? C.primary : '#E6E3DD', opacity: v, transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] }) }] }]}
    />
  );
}

function Label({ children, right }: { children: string; right?: React.ReactNode }) {
  return (
    <View style={styles.labelRow}>
      <T size={12} weight="600" color={INK3} style={{ letterSpacing: 0.9 }}>
        {children.toUpperCase()}
      </T>
      {right}
    </View>
  );
}

type Need = { key: string; tone: 'red' | 'amber' | 'grey'; tag: string; title: string; sub: string; action: string; go: () => void };
const TONE = {
  red: { bar: '#C93D3D', bg: '#FBE6E6', ink: '#C93D3D' },
  amber: { bar: '#C86A12', bg: '#FDF0E1', ink: '#C86A12' },
  grey: { bar: '#4B5160', bg: '#EFEDE9', ink: '#4B5160' },
};

/** Romoa Host · Today: tonight at a glance, tools, what needs you, and today's arrivals and departures. */
export default function HostToday() {
  const { me, counts, refreshCounts } = useBiz();
  const [data, setData] = useState<Dashboard | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    try {
      const d = await api.biz.dashboard();
      smooth();
      setData(d);
    } catch (e) {
      setError(errorMessage(e));
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
      refreshCounts();
    }, [load, refreshCounts]),
  );
  // Something new came in (a booking, a message): refresh by itself.
  const seen = useRef(counts.all);
  useEffect(() => {
    if (counts.all > seen.current) load();
    seen.current = counts.all;
  }, [counts.all, load]);

  const owner = me?.is_owner ?? true;
  const s = data?.stats;
  const t = data?.tonight;
  const name = me?.business_name ?? 'Your business';
  const first = (me?.owner_name && owner ? me.owner_name : me?.business_name ?? '').split(' ')[0];
  const initials = name
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0])
    .join('')
    .toUpperCase();

  // How many squares to draw: one per room, up to 24 (then each square stands for a few rooms).
  const rooms = t?.rooms ?? 0;
  const segN = Math.min(Math.max(rooms, 1), 24);
  const segOn = rooms ? Math.round(((t?.booked ?? 0) / rooms) * segN) : 0;

  const needs: Need[] = [];
  for (const r of data?.requests ?? []) {
    const left = r.answer_by ? Math.max(0, Math.round((new Date(r.answer_by).getTime() - Date.now()) / 3_600_000)) : null;
    needs.push({
      key: `r${r.id}`,
      tone: left != null && left <= 6 ? 'red' : 'amber',
      tag: left != null ? `${left} h left` : 'New request',
      title: `Answer ${r.guest_name.split(' ')[0]}'s request`,
      sub: `${r.room_name} · ${dateRange(r.check_in, r.check_out)} · ${cash(r.total_cents, r.currency)}`,
      action: 'Answer',
      go: () => router.navigate('/business/bookings'),
    });
  }
  if (counts.messages) {
    needs.push({ key: 'msg', tone: 'grey', tag: `${counts.messages} waiting`, title: 'Guest messages', sub: 'Guests are waiting for an answer', action: 'Open', go: () => router.navigate('/business/inbox') });
  }
  if (data?.reviews_waiting) {
    needs.push({
      key: 'rev',
      tone: 'grey',
      tag: `${data.reviews_waiting} to reply`,
      title: 'Reviews to answer',
      sub: data.latest_review ? `${data.latest_review.author_name}: “${data.latest_review.body.slice(0, 40)}${data.latest_review.body.length > 40 ? '…' : ''}”` : 'Thank guests and answer their points',
      action: 'Reply',
      go: () => router.push('/business/reviews'),
    });
  }

  const tools: { href: string; icon: IconName; title: string; sub: string; staff: boolean }[] = [
    { href: '/business/listings', icon: 'bed-outline', title: 'Rooms & extras', sub: `${me?.listings ?? 0} ${me?.listings === 1 ? 'listing' : 'listings'}`, staff: false },
    { href: '/business/earnings', icon: 'wallet-outline', title: 'Money', sub: s ? `${cash(s.earned_month_cents, s.currency)} this month` : 'Earned and coming', staff: false },
    { href: '/business-tools/updates', icon: 'megaphone-outline', title: 'Updates', sub: 'Shown on your stay page', staff: false },
    { href: '/business/reviews', icon: 'star-outline', title: 'Reviews', sub: s?.rating ? `${s.rating.toFixed(1)} · ${data?.reviews_waiting ?? 0} to reply` : 'No reviews yet', staff: false },
    { href: '/business-tools/calendar', icon: 'calendar-outline', title: 'Calendar', sub: 'Open, close, price nights', staff: true },
    { href: '/help', icon: 'help-buoy-outline', title: 'Help', sub: 'Talk to Romoa', staff: true },
  ];

  return (
    <Screen
      background={C.page}
      bottomSpace={120}
      refreshing={refreshing}
      onRefresh={async () => {
        setRefreshing(true);
        await load();
        setRefreshing(false);
      }}
    >
      <View style={styles.pad}>
        <FadeIn style={{ gap: 12 }}>
          <View style={styles.top}>
            <PressableScale onPress={() => router.push('/business-profile')} accessibilityRole="button" accessibilityLabel="Business profile" style={styles.pill}>
              <View style={styles.pillLogo}>
                <T size={10} weight="700" color={C.white}>
                  {initials}
                </T>
              </View>
              <T size={13} weight="600" lines={1}>
                {name}
              </T>
              <Ionicons name="chevron-down" size={14} color={INK3} />
            </PressableScale>
            <PressableScale
              onPress={() => router.push('/notifications')}
              accessibilityRole="button"
              accessibilityLabel={counts.all ? `Alerts, ${counts.all} new` : 'Alerts'}
              style={styles.bell}
            >
              <Ionicons name="notifications-outline" size={19} color={C.ink} />
              {counts.all ? <View style={styles.bellDot} /> : null}
            </PressableScale>
          </View>
          <View style={{ gap: 4 }}>
            <T size={28} weight="700" style={{ letterSpacing: -0.8, lineHeight: 32 }}>
              {greeting()}
              {first ? `, ${first}` : ''}
            </T>
            <T size={14.5} color={C.body}>
              {new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}
            </T>
          </View>
        </FadeIn>

        {me && me.is_owner && me.listings === 0 ? (
          <FadeIn style={styles.setup}>
            <T size={17} weight="700" color={C.white}>
              Set up your stay
            </T>
            <T size={13} color="#D6ECF3">
              Add your details, photos and how you get paid. Travellers can book you once Romoa has checked it.
            </T>
            <PressableScale onPress={() => router.push('/business-start')} style={styles.setupBtn}>
              <T weight="700" color={C.primary}>
                Start ›
              </T>
            </PressableScale>
          </FadeIn>
        ) : null}

        {error && !data ? (
          <ErrorState message={error} onRetry={load} />
        ) : !data || !s ? (
          <View style={{ gap: 12 }}>
            <Skeleton style={{ height: 150, borderRadius: 16 }} />
            <Skeleton style={{ height: 200, borderRadius: 16 }} />
          </View>
        ) : (
          <>
            <FadeIn index={1} style={styles.card}>
              <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
                <T size={34} weight="700" style={{ letterSpacing: -1, lineHeight: 38 }}>
                  {t?.booked ?? 0}
                </T>
                <T size={15} color={C.body}>
                  of {rooms} {rooms === 1 ? 'room' : 'rooms'} booked tonight
                </T>
              </View>
              <View style={{ flexDirection: 'row', gap: 4 }} accessibilityLabel={`${t?.booked ?? 0} of ${rooms} rooms booked`}>
                {Array.from({ length: segN }, (_, i) => (
                  <Seg key={i} on={i < segOn} i={i} />
                ))}
              </View>
              <View style={styles.stats}>
                {[
                  [String(t?.arriving ?? 0), 'arriving'],
                  [String(t?.leaving ?? 0), 'leaving'],
                  ...(owner ? [[cash(t?.earned_today_cents ?? 0, s.currency), 'earned today']] : [[`${data.requests.length}`, 'to answer']]),
                ].map(([v, l], i) => (
                  <View key={l} style={[styles.stat, i > 0 && styles.statLine]}>
                    <T size={19} weight="700">
                      {v}
                    </T>
                    <T size={12.5} color={INK3}>
                      {l}
                    </T>
                  </View>
                ))}
              </View>
            </FadeIn>

            <FadeIn index={2} style={{ gap: 8 }}>
              <Label>Tools</Label>
              <View style={styles.tools}>
                {tools
                  .filter((x) => (owner ? x.href !== '/business-tools/calendar' && x.href !== '/help' : x.staff))
                  .map((x) => (
                    <PressableScale key={x.title} onPress={() => router.push(x.href as never)} accessibilityRole="button" accessibilityLabel={x.title} outerStyle={styles.toolOuter} style={styles.tool}>
                      <View style={styles.between}>
                        <View style={styles.toolIcon}>
                          <Ionicons name={x.icon} size={19} color={C.primary} />
                        </View>
                        <Ionicons name="chevron-forward" size={15} color="#A3A8B1" />
                      </View>
                      <View style={{ gap: 2 }}>
                        <T size={15} weight="600">
                          {x.title}
                        </T>
                        <T size={12.5} color={INK3} lines={1}>
                          {x.sub}
                        </T>
                      </View>
                    </PressableScale>
                  ))}
              </View>
            </FadeIn>

            <FadeIn index={3} style={{ gap: 8 }}>
              <Label>{`Needs you · ${needs.length}`}</Label>
              <View style={styles.list}>
                {needs.length === 0 ? (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 16 }}>
                    <Ionicons name="checkmark-circle-outline" size={20} color={C.green} />
                    <T size={14} color={C.body}>
                      Nothing needs you right now.
                    </T>
                  </View>
                ) : (
                  needs.map((n, i) => (
                    <View key={n.key} style={[styles.need, i === needs.length - 1 && { borderBottomWidth: 0 }]}>
                      <View style={[styles.needBar, { backgroundColor: TONE[n.tone].bar }]} />
                      <View style={{ flex: 1, gap: 3 }}>
                        <View style={[styles.tag, { backgroundColor: TONE[n.tone].bg }]}>
                          <T size={11.5} weight="600" color={TONE[n.tone].ink}>
                            {n.tag}
                          </T>
                        </View>
                        <T size={15} weight="600">
                          {n.title}
                        </T>
                        <T size={13} color={INK3} lines={2}>
                          {n.sub}
                        </T>
                      </View>
                      <PressableScale onPress={n.go} accessibilityRole="button" style={styles.needBtn}>
                        <T size={13} weight="600">
                          {n.action}
                        </T>
                      </PressableScale>
                    </View>
                  ))
                )}
              </View>
            </FadeIn>

            <FadeIn index={4} style={{ gap: 10 }}>
              <Label
                right={
                  owner ? (
                    <PressableScale onPress={() => router.navigate('/business/analytics')} accessibilityRole="link">
                      <T size={13.5} weight="600" color={C.primary}>
                        Calendar
                      </T>
                    </PressableScale>
                  ) : undefined
                }
              >
                Today
              </Label>
              {data.today.length === 0 ? (
                <T size={14} color={C.body}>
                  No arrivals or departures today.
                </T>
              ) : (
                data.today.map((r, i) => {
                  const done = r.kind === 'out' ? r.status === 'completed' : r.status === 'checked_in';
                  const last = i === data.today.length - 1;
                  return (
                    <View key={`${r.booking_id}-${r.kind}`}>
                      <View style={styles.tRow}>
                        <T size={13} color={done ? INK3 : C.ink} style={styles.tTime}>
                          {r.at.slice(0, 5)}
                        </T>
                        <View style={{ alignItems: 'center' }}>
                          <View style={[styles.tDot, { backgroundColor: done ? '#E3F3EA' : C.soft }]}>
                            <Ionicons name={done ? 'checkmark' : r.kind === 'in' ? 'key-outline' : 'exit-outline'} size={15} color={done ? C.green : C.primary} />
                          </View>
                          {!last ? <View style={styles.tLine} /> : null}
                        </View>
                        <View style={{ flex: 1, paddingTop: 6, gap: 2 }}>
                          <T size={14.5} weight="600" color={done ? INK3 : C.ink}>
                            {r.guest_name.split(' ')[0]} {r.kind === 'in' ? (done ? 'checked in' : 'checks in') : 'leaves'}
                          </T>
                          <T size={12.5} color={INK3}>
                            {r.room_name} · {r.guests} {r.guests === 1 ? 'guest' : 'guests'}
                          </T>
                        </View>
                        {r.kind === 'in' && r.status === 'held' ? (
                          <PressableScale
                            onPress={() => router.push({ pathname: '/business-tools/booking', params: { id: r.booking_id, checkin: '1' } } as never)}
                            style={styles.checkBtn}
                          >
                            <T size={13} weight="600" color={C.white}>
                              Check in
                            </T>
                          </PressableScale>
                        ) : null}
                      </View>
                    </View>
                  );
                })
              )}
            </FadeIn>
          </>
        )}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  pad: { paddingHorizontal: 20, gap: 22 },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  pill: { height: 30, paddingLeft: 6, paddingRight: 10, borderRadius: 15, borderWidth: 1, borderColor: C.line, backgroundColor: C.white, flexDirection: 'row', alignItems: 'center', gap: 6, maxWidth: 260 },
  pillLogo: { width: 20, height: 20, borderRadius: 6, backgroundColor: C.primary, alignItems: 'center', justifyContent: 'center' },
  bell: { width: 42, height: 42, borderRadius: 21, borderWidth: 1, borderColor: C.line, backgroundColor: C.white, alignItems: 'center', justifyContent: 'center' },
  bellDot: { position: 'absolute', top: 9, right: 10, width: 8, height: 8, borderRadius: 4, backgroundColor: '#C86A12', borderWidth: 2, borderColor: C.white },
  setup: { padding: 16, borderRadius: 16, backgroundColor: C.primary, gap: 8 },
  setupBtn: { alignSelf: 'flex-start', height: 40, paddingHorizontal: 16, borderRadius: 10, backgroundColor: C.white, justifyContent: 'center', marginTop: 4 },
  card: { borderRadius: 16, backgroundColor: C.white, borderWidth: 1, borderColor: C.line, padding: 16, gap: 14 },
  seg: { flex: 1, height: 26, borderRadius: 5 },
  stats: { flexDirection: 'row', borderTopWidth: 1, borderTopColor: LINE2, paddingTop: 12 },
  stat: { flex: 1, gap: 1 },
  statLine: { paddingLeft: 12, borderLeftWidth: 1, borderLeftColor: LINE2 },
  labelRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 8 },
  between: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  tools: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  toolOuter: { width: '48%', flexGrow: 1 },
  tool: { padding: 14, borderRadius: 14, backgroundColor: C.white, borderWidth: 1, borderColor: C.line, gap: 12, width: '100%' },
  toolIcon: { width: 38, height: 38, borderRadius: 10, backgroundColor: C.soft, alignItems: 'center', justifyContent: 'center' },
  list: { borderRadius: 14, backgroundColor: C.white, borderWidth: 1, borderColor: C.line, paddingHorizontal: 16 },
  need: { flexDirection: 'row', gap: 12, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: LINE2, alignItems: 'center' },
  needBar: { width: 4, alignSelf: 'stretch', borderRadius: 2 },
  tag: { height: 22, paddingHorizontal: 8, borderRadius: 11, alignSelf: 'flex-start', justifyContent: 'center' },
  needBtn: { height: 36, paddingHorizontal: 12, borderRadius: 10, borderWidth: 1, borderColor: C.edge, backgroundColor: C.white, justifyContent: 'center' },
  tRow: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  tTime: { width: 44, paddingTop: 9, fontVariant: ['tabular-nums'] },
  tDot: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  tLine: { width: 1.5, height: 26, backgroundColor: C.line },
  checkBtn: { height: 36, paddingHorizontal: 12, borderRadius: 10, backgroundColor: C.primary, justifyContent: 'center', marginTop: 4 },
});

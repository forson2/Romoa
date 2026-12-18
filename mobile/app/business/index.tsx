import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { api, errorMessage } from '../../src/api';
import { useAuth } from '../../src/auth';
import { dialog } from '../../src/dialog';
import { CheckIn, RequestCard } from '../../src/bizkit';
import { NEED_LABEL, cash, useBiz } from '../../src/business';
import { Tag } from '../../src/kit';
import type { Dashboard } from '../../src/types';
import { C, Card, CountUp, ErrorState, FadeIn, Nudge, PressableScale, Screen, Skeleton, smooth, T } from '../../src/ui';

// The business tools. Staff see the ones for running the day; the rest stay with the owner.
const TOOLS = [
  { href: '/business-tools/calendar', icon: '📅', title: 'Calendar', sub: 'Book, close and price nights', bg: '#EFF6FF', staff: false },
  { href: '/business-tools/deals', icon: '🏷️', title: 'Deals', sub: 'Long stay, early bird, last minute', bg: '#ECFDF5', staff: false },
  { href: '/business-tools/updates', icon: '📣', title: 'Updates', sub: 'Tell travellers what is new', bg: '#FEF3C7', staff: false },
  { href: '/business-tools/insights', icon: '📈', title: 'Views & bookings', sub: 'Visits and places nearby', bg: '#EEF2FF', staff: false },
  { href: '/help', icon: '🛟', title: 'Help & complaints', sub: 'Tell Romoa about a problem', bg: '#FEF2F2', staff: true },
  { href: '/business/listings?add=1', icon: '➕', title: 'Add a listing', sub: 'A room, tour or service', bg: '#F1F5F9', staff: false },
];

export default function BizDashboard() {
  const { me, counts, refreshCounts } = useBiz();
  const { signOut } = useAuth();
  const logOut = () =>
    dialog(
      'Log out?',
      'Your listings, bookings and messages stay saved. Log back in any time.',
      [
        { text: 'Stay', style: 'cancel' },
        { text: 'Log out', style: 'destructive', onPress: () => signOut() },
      ],
      'log-out-outline',
    );
  const [data, setData] = useState<Dashboard | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [checking, setChecking] = useState<string | null>(null);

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
  // Something new came in (a booking, a message): refresh the dashboard by itself.
  const seen = useRef(counts.all);
  useEffect(() => {
    if (counts.all > seen.current) load();
    seen.current = counts.all;
  }, [counts.all, load]);

  const owner = me?.is_owner ?? true;
  const s = data?.stats;
  const name = me?.business_name ?? 'Your business';
  const initials = name
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0])
    .join('')
    .toUpperCase();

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
        <FadeIn style={styles.head}>
          <View style={styles.logo}>
            <T size={18} weight="700" color={C.white}>
              {initials}
            </T>
          </View>
          <View style={{ flex: 1, gap: 3 }}>
            <T size={19} weight="700" lines={1}>
              {name}
            </T>
            <T size={13} color={C.muted}>
              {owner ? `${me?.listings ?? 0} listings` : `Team member · ${me?.owner_name ?? ''}`}
            </T>
          </View>
          <PressableScale onPress={() => router.push('/business-profile')} style={styles.profileBtn} accessibilityLabel="Business profile">
            <View style={styles.profileIcon}>
              <Ionicons name="person" size={14} color={C.primary} />
            </View>
            <T size={13} weight="700">
              Profile
            </T>
          </PressableScale>
          <PressableScale
            onPress={() => router.push('/notifications')}
            style={styles.logoutBtn}
            accessibilityRole="button"
            accessibilityLabel={counts.all ? `Notifications, ${counts.all} new` : 'Notifications'}
          >
            <Nudge count={counts.all}>
              <Ionicons name={counts.all ? 'notifications' : 'notifications-outline'} size={20} color={counts.all ? C.primary : C.muted} />
            </Nudge>
            {counts.all ? (
              <View style={styles.bellDot}>
                <T size={10} weight="700" color={C.white}>
                  {counts.all > 9 ? '9+' : counts.all}
                </T>
              </View>
            ) : null}
          </PressableScale>
          <PressableScale onPress={() => router.push('/help' as never)} style={styles.logoutBtn} accessibilityRole="button" accessibilityLabel="Help from Romoa">
            <Ionicons name="help-buoy-outline" size={20} color={C.muted} />
          </PressableScale>
          <PressableScale onPress={logOut} style={styles.logoutBtn} accessibilityRole="button" accessibilityLabel="Log out">
            <Ionicons name="log-out-outline" size={20} color={C.muted} />
          </PressableScale>
        </FadeIn>

        {me && me.is_owner && me.listings === 0 ? (
          <FadeIn style={styles.setup}>
            <T size={17} weight="700" color={C.white}>
              Set up your business
            </T>
            <T size={13} color="#DBEAFE">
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
            <Skeleton style={{ height: 160 }} />
            <Skeleton style={{ height: 180 }} />
          </View>
        ) : (
          <>
            <FadeIn index={1} style={styles.stats}>
              {[
                { label: 'Bookings', value: String(s.bookings_month), count: s.bookings_month, fmt: (n: number) => String(n), note: 'This month', ink: C.green },
                owner
                  ? { label: 'Earned', value: cash(s.earned_month_cents, s.currency), count: s.earned_month_cents, fmt: (n: number) => cash(n, s.currency), note: 'After check-in, this month', ink: C.muted }
                  : null,
                { label: 'Rating', value: s.rating ? `★ ${s.rating.toFixed(1)}` : '–', note: `${s.review_count} reviews`, ink: C.muted },
                {
                  label: 'You answer',
                  value: s.answer_rate != null ? `${s.answer_rate}%` : '–',
                  note: s.answer_hours != null ? `Usually within ${Math.max(1, Math.round(s.answer_hours))} h · helps you rank` : 'Answer requests to rank higher',
                  ink: C.green,
                },
              ]
                .filter(Boolean)
                .map((x) => (
                  <View key={x!.label} style={styles.stat}>
                    <T size={12} weight="600" color={C.muted}>
                      {x!.label}
                    </T>
                    {'count' in x! && x!.count != null ? (
                      <CountUp value={x!.count} format={x!.fmt} />
                    ) : (
                      <T size={20} weight="700">
                        {x!.value}
                      </T>
                    )}
                    <T size={11} weight="700" color={x!.ink}>
                      {x!.note}
                    </T>
                  </View>
                ))}
            </FadeIn>

            {data.fit_needs.length ? (
              <FadeIn index={2} style={styles.fit}>
                <T size={12} weight="700" color="#BFDBFE" style={{ letterSpacing: 0.6 }}>
                  FIT FOR ME
                </T>
                <T size={17} weight="700" color={C.white} style={{ lineHeight: 23 }}>
                  Travellers on Romoa who need what you offer
                </T>
                <View style={styles.wrap}>
                  {data.fit_needs.map((n) => (
                    <View key={n.need} style={styles.fitChip}>
                      <T size={12} weight="700" color={C.white}>
                        {NEED_LABEL[n.need]} · {n.travellers}
                      </T>
                    </View>
                  ))}
                </View>
                {data.tip_need && owner ? (
                  <PressableScale onPress={() => router.navigate('/business/listings')} style={styles.tip}>
                    <T size={13} weight="600" color="#1E3A8A">
                      Tip: {data.tip_need.travellers} travellers need <T size={13} weight="700" color="#1E3A8A">{NEED_LABEL[data.tip_need.need].toLowerCase()}</T>. Add it to a
                      listing if it's true ›
                    </T>
                  </PressableScale>
                ) : null}
              </FadeIn>
            ) : null}

            <View style={{ gap: 12 }}>
              <View style={styles.between}>
                <View>
                  <T size={19} weight="700">
                    New requests
                  </T>
                  <T size={13} color={C.muted}>
                    {data.requests.length ? `${data.requests.length} waiting for your answer` : 'All answered'}
                  </T>
                </View>
                <PressableScale onPress={() => router.navigate('/business/bookings')}>
                  <T weight="700" color={C.primary}>
                    All ›
                  </T>
                </PressableScale>
              </View>
              {data.requests.map((r) => (
                <RequestCard key={r.id} booking={r} onDone={() => load()} />
              ))}
            </View>

            <View style={{ gap: 12 }}>
              <T size={19} weight="700">
                Today · {new Date().toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })}
              </T>
              <Card style={{ paddingVertical: 4 }}>
                {data.today.length === 0 ? (
                  <T color={C.muted} style={{ padding: 16 }}>
                    No arrivals or departures today.
                  </T>
                ) : (
                  data.today.map((t, i) => (
                    <View key={`${t.booking_id}-${t.kind}`} style={[styles.todayRow, i > 0 && styles.divider]}>
                      <View style={styles.row}>
                        <Tag
                          label={`${t.kind === 'in' ? 'IN' : 'OUT'} ${t.at.slice(0, 5)}`}
                          bg={t.kind === 'in' ? C.greenSoft : C.bg}
                          ink={t.kind === 'in' ? C.green : C.muted}
                        />
                        <View style={{ flex: 1 }}>
                          <T weight="700">
                            {t.guest_name.split(' ')[0]} · {t.room_name}
                          </T>
                          <T size={12} color={C.muted}>
                            {t.guests} guest{t.guests > 1 ? 's' : ''} · {t.status === 'checked_in' ? 'checked in' : `paid ${cash(t.total_cents, t.currency)}`}
                          </T>
                        </View>
                        {t.kind === 'in' && t.status === 'held' && checking !== t.booking_id ? (
                          <PressableScale onPress={() => { smooth(); setChecking(t.booking_id); }} style={styles.checkBtn}>
                            <T size={13} weight="700" color={C.white}>
                              Check in
                            </T>
                          </PressableScale>
                        ) : t.status === 'checked_in' && t.kind === 'in' ? (
                          <Ionicons name="checkmark-circle" size={22} color={C.green} />
                        ) : null}
                      </View>
                      {checking === t.booking_id ? (
                        <CheckIn
                          booking={{ id: t.booking_id, guest_name: t.guest_name }}
                          onDone={() => {
                            setChecking(null);
                            load();
                          }}
                        />
                      ) : null}
                    </View>
                  ))
                )}
              </Card>
            </View>

            {data.latest_review ? (
              <View style={{ gap: 12 }}>
                <View style={styles.between}>
                  <View style={{ flex: 1 }}>
                    <T size={19} weight="700">
                      Latest reviews
                    </T>
                    <T size={13} color={C.muted}>
                      {s.rating ? `★ ${s.rating.toFixed(1)} from ${s.review_count} reviews` : ''}
                      {data.reviews_waiting ? ` · ${data.reviews_waiting} waiting for a reply` : ''}
                    </T>
                  </View>
                  <PressableScale onPress={() => router.navigate({ pathname: '/business/inbox', params: { tab: 'rev' } })}>
                    <T weight="700" color={C.primary}>
                      Reply ›
                    </T>
                  </PressableScale>
                </View>
                <Card style={{ padding: 14, gap: 6 }}>
                  <View style={styles.between}>
                    <T weight="700">{data.latest_review.author_name}</T>
                    <T weight="700" color="#D97706">
                      {'★'.repeat(data.latest_review.rating)}
                    </T>
                  </View>
                  <T size={14} color={C.body} style={{ lineHeight: 20 }}>
                    {data.latest_review.body}
                  </T>
                </Card>
              </View>
            ) : null}

            <View style={{ gap: 12 }}>
              <T size={19} weight="700">
                Tools
              </T>
              <View style={styles.tools}>
                {TOOLS.filter((t) => owner || t.staff).map((t) => (
                  <PressableScale
                    key={t.title}
                    onPress={() => router.push(t.href as never)}
                    accessibilityRole="button"
                    accessibilityLabel={t.title}
                    outerStyle={styles.toolOuter}
                    style={styles.tool}
                  >
                    <View style={[styles.toolIcon, { backgroundColor: t.bg }]}>
                      <T size={19}>{t.icon}</T>
                    </View>
                    <View>
                      <T size={14} weight="700">
                        {t.title}
                      </T>
                      <T size={12} color={C.muted} style={{ lineHeight: 16 }}>
                        {t.sub}
                      </T>
                    </View>
                  </PressableScale>
                ))}
              </View>
            </View>
          </>
        )}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  pad: { paddingHorizontal: 20, gap: 22 },
  setup: { padding: 16, borderRadius: 22, backgroundColor: C.primary, gap: 8 },
  setupBtn: { alignSelf: 'flex-start', height: 40, paddingHorizontal: 16, borderRadius: 20, backgroundColor: C.white, justifyContent: 'center', marginTop: 4 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  logo: { width: 52, height: 52, borderRadius: 16, backgroundColor: '#0EA5E9', alignItems: 'center', justifyContent: 'center' },
  bellDot: { position: 'absolute', top: -3, right: -3, minWidth: 18, height: 18, paddingHorizontal: 4, borderRadius: 9, backgroundColor: C.red, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: C.white },
  logoutBtn: { width: 40, height: 40, borderRadius: 20, borderWidth: 1, borderColor: C.line, backgroundColor: C.white, alignItems: 'center', justifyContent: 'center' },
  profileBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 40, paddingLeft: 6, paddingRight: 12, borderRadius: 20, borderWidth: 1, borderColor: C.line, backgroundColor: C.white },
  profileIcon: { width: 28, height: 28, borderRadius: 14, backgroundColor: C.soft, alignItems: 'center', justifyContent: 'center' },
  switch: { height: 40, paddingHorizontal: 12, borderRadius: 20, borderWidth: 1, borderColor: C.line, backgroundColor: C.white, justifyContent: 'center' },
  stats: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  stat: { width: '48.5%', flexGrow: 1, padding: 12, borderRadius: 18, backgroundColor: C.white, borderWidth: 1, borderColor: C.line, gap: 4 },
  fit: { padding: 16, borderRadius: 22, backgroundColor: '#1E3A8A', gap: 10 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  fitChip: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.16)' },
  tip: { marginTop: 4, padding: 12, borderRadius: 14, backgroundColor: C.white },
  between: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', gap: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  todayRow: { padding: 14, gap: 10 },
  divider: { borderTopWidth: 1, borderTopColor: C.line },
  checkBtn: { height: 36, paddingHorizontal: 12, borderRadius: 12, backgroundColor: C.primary, alignItems: 'center', justifyContent: 'center' },
  action: { flex: 1, padding: 14, borderRadius: 18, backgroundColor: C.white, borderWidth: 1, borderColor: C.line },
  tools: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  toolOuter: { width: '48%', flexGrow: 1 },
  tool: { padding: 14, borderRadius: 18, backgroundColor: C.white, borderWidth: 1, borderColor: C.line, gap: 8 },
  toolIcon: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  field: { flex: 1, height: 44, borderRadius: 12, borderWidth: 1.5, borderColor: C.edge, paddingHorizontal: 12, fontSize: 15, color: C.ink, backgroundColor: C.white },
});

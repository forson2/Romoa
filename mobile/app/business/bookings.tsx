import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { api, errorMessage } from '../../src/api';
import { Avatar, RequestCard, needsText } from '../../src/bizkit';
import { cash, shortDates, useBiz } from '../../src/business';
import { isoDate } from '../../src/format';
import { Tag } from '../../src/kit';
import type { GuestBooking } from '../../src/types';
import { Empty, ErrorState, FadeIn, PressableScale, Screen, Segmented, Skeleton, T, haptic, smooth, useToast } from '../../src/ui';
import { H as C } from '../../src/host';
import { WeekGrid } from '../../src/WeekGrid';

type Tab = 'req' | 'up' | 'past';

const openBooking = (id: string, checkin?: boolean) => router.push({ pathname: '/business-tools/booking', params: { id, ...(checkin ? { checkin: '1' } : {}) } } as never);
const isRequest = (b: GuestBooking) => b.status === 'held' && !b.accepted_at;
const isUpcoming = (b: GuestBooking) => (b.status === 'held' && !!b.accepted_at) || b.status === 'checked_in';

function statusTag(b: GuestBooking): { label: string; bg: string; ink: string } {
  if (b.status === 'checked_in') return { label: 'Checked in', bg: C.greenSoft, ink: C.green };
  if (b.status === 'held') return { label: 'Confirmed', bg: C.soft, ink: C.primary };
  if (b.status === 'completed') return { label: 'Stayed', bg: C.bg, ink: C.muted };
  if (b.no_show) return { label: 'No-show', bg: '#FEF2F2', ink: '#991B1B' };
  if (b.decline_reason) return { label: 'Declined', bg: C.bg, ink: C.muted };
  return { label: b.status === 'refunded' ? 'Refunded' : 'Cancelled', bg: C.bg, ink: C.muted };
}

export default function BizBookings() {
  const toast = useToast();
  const [list, setList] = useState<GuestBooking[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>('req');
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    try {
      const l = await api.biz.bookings();
      smooth();
      setList(l);
    } catch (e) {
      setError(errorMessage(e));
    }
  }, []);
  // New bookings arrived while this tab is open: show them without a pull.
  const { counts, me } = useBiz();
  const seenCount = useRef(counts.bookings);
  useEffect(() => {
    if (counts.bookings > seenCount.current) load();
    seenCount.current = counts.bookings;
  }, [counts.bookings, load]);
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const groups = useMemo(() => {
    const all = list ?? [];
    return {
      req: all.filter(isRequest),
      up: all.filter(isUpcoming),
      past: all.filter((b) => !isRequest(b) && !isUpcoming(b)).reverse(),
    };
  }, [list]);

  const replace = (b: GuestBooking) => {
    smooth();
    setList((l) => l?.map((x) => (x.id === b.id ? { ...x, ...b } : x)) ?? null);
  };

  const shown = groups[tab];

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
          <View style={styles.between}>
            <View style={styles.pill}>
              <View style={styles.pillLogo}>
                <T size={10} weight="700" color={C.white}>
                  {(me?.business_name ?? 'R').split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase()}
                </T>
              </View>
              <T size={13} weight="600" lines={1}>
                {me?.business_name ?? 'Your stay'}
              </T>
            </View>
            <PressableScale onPress={() => router.push('/notifications')} accessibilityRole="button" accessibilityLabel="Alerts" style={styles.bell}>
              <Ionicons name="notifications-outline" size={19} color={C.ink} />
              {counts.all ? <View style={styles.bellDot} /> : null}
            </PressableScale>
          </View>
          <T size={28} weight="700" style={{ letterSpacing: -0.8, lineHeight: 32 }}>
            Bookings
          </T>
        </FadeIn>

        <FadeIn index={1} style={{ gap: 8 }}>
          <View style={styles.between}>
            <T size={12} weight="600" color="#7A808C" style={{ letterSpacing: 0.9 }}>
              THIS WEEK
            </T>
            {me?.is_owner !== false ? (
              <PressableScale onPress={() => router.push('/business-tools/calendar')} accessibilityRole="link">
                <T size={13.5} weight="600" color={C.primary}>
                  Full calendar
                </T>
              </PressableScale>
            ) : null}
          </View>
          {list ? <WeekGrid list={list} /> : <Skeleton style={{ height: 180, borderRadius: 14 }} />}
        </FadeIn>

        <Segmented<Tab>
          value={tab}
          onChange={(t) => {
            smooth();
            setTab(t);
          }}
          options={[
            { key: 'req', label: `Requests${groups.req.length ? ` · ${groups.req.length}` : ''}` },
            { key: 'up', label: 'Upcoming' },
            { key: 'past', label: 'Past' },
          ]}
        />

        {error && !list ? (
          <ErrorState message={error} onRetry={load} />
        ) : !list ? (
          <View style={{ gap: 10 }}>
            <Skeleton style={{ height: 170 }} />
            <Skeleton style={{ height: 170 }} />
          </View>
        ) : shown.length === 0 ? (
          <Empty
            icon="calendar-outline"
            title={tab === 'req' ? 'No requests waiting' : tab === 'up' ? 'No upcoming guests' : 'No past stays yet'}
            body={tab === 'req' ? 'New ones show up here and on your dashboard.' : 'Accepted bookings show up here.'}
          />
        ) : tab === 'req' ? (
          <View style={{ gap: 10 }}>
            {shown.map((b) => (
              <RequestCard key={b.id} booking={b} onDone={replace} onOpen={() => openBooking(b.id)} />
            ))}
          </View>
        ) : (
          <View style={{ gap: 10 }}>
            {shown.map((b, i) => {
              const tag = statusTag(b);
              const canCheckIn = b.status === 'held' && b.check_in <= isoDate(new Date());
              return (
                <FadeIn key={b.id} index={i} style={styles.card}>
                  <PressableScale scaleTo={0.985} onPress={() => openBooking(b.id)} accessibilityRole="button" accessibilityLabel={`Open the booking of ${b.guest_name}`} style={styles.row}>
                    <Avatar name={b.guest_name} />
                    <View style={{ flex: 1, gap: 2 }}>
                      <View style={styles.between}>
                        <T weight="700">{b.guest_name}</T>
                        <Tag label={tag.label} bg={tag.bg} ink={tag.ink} />
                      </View>
                      <T size={13} color={C.muted}>
                        {b.room_name} · {shortDates(b.check_in, b.check_out)} · {b.guests} guest{b.guests > 1 ? 's' : ''}
                      </T>
                    </View>
                    <Ionicons name="chevron-forward" size={17} color="#7A808C" />
                  </PressableScale>
                  {b.guest_needs.length ? (
                    <View style={styles.needs}>
                      <T size={12} weight="700" color={C.amberInk}>
                        Guest needs
                      </T>
                      <T size={13} color="#78350F">
                        {needsText(b)}
                      </T>
                    </View>
                  ) : null}
                  <View style={styles.between}>
                    <T size={13} color={C.muted}>
                      {b.decline_reason
                        ? `Declined: ${b.decline_reason}`
                        : b.refund_cents
                          ? `Refunded ${cash(b.refund_cents, b.currency)}`
                          : b.status === 'completed'
                            ? 'Paid out'
                            : 'Paid · held by Romoa'}
                    </T>
                    <T weight="700">{cash(b.total_cents, b.currency)}</T>
                  </View>
                  {b.dispute_status ? (
                    <PressableScale
                      onPress={() => router.push(`/business-dispute/${b.id}` as never)}
                      accessibilityRole="button"
                      style={[styles.dispute, b.dispute_status === 'open' ? null : { backgroundColor: C.bg }]}
                    >
                      <Ionicons name="flag" size={16} color={b.dispute_status === 'open' ? C.redDark : C.muted} />
                      <T size={13} weight="700" color={b.dispute_status === 'open' ? C.redDark : C.muted} style={{ flex: 1 }}>
                        {b.dispute_status === 'open'
                          ? 'The guest reported a problem · tell us your side'
                          : b.dispute_status === 'answered'
                            ? 'Problem report · Romoa is deciding'
                            : 'Problem report · decided'}
                      </T>
                      <Ionicons name="chevron-forward" size={16} color={C.muted} />
                    </PressableScale>
                  ) : null}
                  <View style={styles.row}>
                    <PressableScale outerStyle={{ flex: 1 }}
                      onPress={async () => {
                        try {
                          const c = await api.biz.bookingConversation(b.id);
                          router.push({
                            pathname: '/chat/[id]',
                            params: { id: c.conversation_id, as: 'business', title: b.guest_name, booking: b.id },
                          });
                        } catch (e) {
                          toast(errorMessage(e), 'error');
                        }
                      }}
                      style={[styles.btn, styles.ghost]}
                    >
                      <T weight="700">Message{b.unread ? ` · ${b.unread}` : ''}</T>
                    </PressableScale>
                    {canCheckIn ? (
                      <PressableScale outerStyle={{ flex: 1 }} onPress={() => openBooking(b.id, true)} style={[styles.btn, styles.primary]}>
                        <T weight="700" color={C.white}>
                          Check in
                        </T>
                      </PressableScale>
                    ) : b.status === 'checked_in' && b.check_out <= isoDate(new Date()) ? (
                      <PressableScale outerStyle={{ flex: 1 }}
                        onPress={async () => {
                          try {
                            replace(await api.biz.complete(b.id));
                            haptic.success();
                            toast('Stay completed');
                          } catch (e) {
                            toast(errorMessage(e), 'error');
                          }
                        }}
                        style={[styles.btn, styles.primary]}
                      >
                        <T weight="700" color={C.white}>
                          Checked out
                        </T>
                      </PressableScale>
                    ) : null}
                  </View>
                </FadeIn>
              );
            })}
          </View>
        )}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  dispute: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12, borderRadius: 14, backgroundColor: C.redSoft },
  pad: { paddingHorizontal: 20, gap: 22 },
  bell: { width: 42, height: 42, borderRadius: 21, borderWidth: 1, borderColor: C.line, backgroundColor: C.white, alignItems: 'center', justifyContent: 'center' },
  bellDot: { position: 'absolute', top: 9, right: 10, width: 8, height: 8, borderRadius: 4, backgroundColor: '#C86A12', borderWidth: 2, borderColor: C.white },
  pill: { height: 30, paddingLeft: 6, paddingRight: 10, borderRadius: 15, borderWidth: 1, borderColor: C.line, backgroundColor: C.white, flexDirection: 'row', alignItems: 'center', gap: 6 },
  pillLogo: { width: 20, height: 20, borderRadius: 6, backgroundColor: C.primary, alignItems: 'center', justifyContent: 'center' },
  between: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  week: { flexDirection: 'row', gap: 6 },
  day: { flex: 1, height: 64, borderRadius: 12, backgroundColor: C.white, borderWidth: 1.5, borderColor: C.line, alignItems: 'center', justifyContent: 'center', gap: 2 },
  dayOn: { borderColor: C.primary, backgroundColor: C.soft },
  card: { padding: 14, borderRadius: 14, backgroundColor: C.white, borderWidth: 1, borderColor: C.line, gap: 10 },
  needs: { padding: 10, borderRadius: 12, backgroundColor: '#FFFBEB', gap: 2 },
  btn: { width: '100%', height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  ghost: { borderWidth: 1.5, borderColor: C.edge, backgroundColor: C.white },
  primary: { backgroundColor: C.primary },
});

import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { api, errorMessage } from '../../src/api';
import { Avatar, CheckIn, RequestCard, needsText } from '../../src/bizkit';
import { cash, shortDates, useBiz } from '../../src/business';
import { isoDate } from '../../src/format';
import { Tag } from '../../src/kit';
import type { GuestBooking } from '../../src/types';
import { C, Empty, ErrorState, FadeIn, H1, PressableScale, Screen, Segmented, Skeleton, T, haptic, smooth, useToast } from '../../src/ui';

type Tab = 'req' | 'up' | 'past';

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
  const [checking, setChecking] = useState<string | null>(null);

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
  const { counts } = useBiz();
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

  // Rooms taken on each of the next 7 days.
  const week = useMemo(() => {
    const today = new Date();
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() + i);
      const day = isoDate(d);
      const n = (list ?? []).filter((b) => (b.status === 'held' || b.status === 'checked_in') && b.check_in <= day && b.check_out > day).length;
      return { key: day, wd: d.toLocaleDateString('en-GB', { weekday: 'short' }), n: d.getDate(), booked: n, today: i === 0 };
    });
  }, [list]);

  const replace = (b: GuestBooking) => {
    smooth();
    setList((l) => l?.map((x) => (x.id === b.id ? { ...x, ...b } : x)) ?? null);
    setChecking(null);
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
        <FadeIn style={{ gap: 2 }}>
          <H1>Bookings</H1>
          <T color={C.muted}>Requests, arrivals and past stays</T>
        </FadeIn>

        <FadeIn index={1} style={{ gap: 8 }}>
          <View style={styles.between}>
            <T size={13} weight="700">
              Next 7 days
            </T>
            <T size={13} color={C.muted}>
              Rooms booked
            </T>
          </View>
          <View style={styles.week}>
            {week.map((d) => (
              <View key={d.key} style={[styles.day, d.today && styles.dayOn]}>
                <T size={11} weight="700" color={C.muted}>
                  {d.wd}
                </T>
                <T size={15} weight="700">
                  {d.n}
                </T>
                <T size={11} weight="700" color={d.booked ? C.green : C.faint}>
                  {d.booked}
                </T>
              </View>
            ))}
          </View>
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
              <RequestCard key={b.id} booking={b} onDone={replace} />
            ))}
          </View>
        ) : (
          <View style={{ gap: 10 }}>
            {shown.map((b, i) => {
              const tag = statusTag(b);
              const canCheckIn = b.status === 'held' && b.check_in <= isoDate(new Date());
              return (
                <FadeIn key={b.id} index={i} style={styles.card}>
                  <View style={styles.row}>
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
                  </View>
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
                  {checking === b.id ? <CheckIn booking={b} onDone={replace} /> : null}
                  <View style={styles.row}>
                    <PressableScale
                      onPress={async () => {
                        try {
                          const c = await api.biz.bookingConversation(b.id);
                          router.push({
                            pathname: '/chat/[id]',
                            params: { id: c.conversation_id, as: 'business', title: b.guest_name, sub: `${b.room_name} · ${shortDates(b.check_in, b.check_out)}` },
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
                      <PressableScale onPress={() => { haptic.select(); smooth(); setChecking(checking === b.id ? null : b.id); }} style={[styles.btn, styles.primary]}>
                        <T weight="700" color={C.white}>
                          {checking === b.id ? 'Cancel' : 'Check in'}
                        </T>
                      </PressableScale>
                    ) : b.status === 'checked_in' && b.check_out <= isoDate(new Date()) ? (
                      <PressableScale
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
  pad: { paddingHorizontal: 20, gap: 18 },
  between: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  week: { flexDirection: 'row', gap: 6 },
  day: { flex: 1, height: 64, borderRadius: 12, backgroundColor: C.white, borderWidth: 1.5, borderColor: C.line, alignItems: 'center', justifyContent: 'center', gap: 2 },
  dayOn: { borderColor: C.primary, backgroundColor: C.soft },
  card: { padding: 14, borderRadius: 22, backgroundColor: C.white, borderWidth: 1, borderColor: C.line, gap: 10 },
  needs: { padding: 10, borderRadius: 12, backgroundColor: '#FFFBEB', gap: 2 },
  btn: { flex: 1, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  ghost: { borderWidth: 1.5, borderColor: C.edge, backgroundColor: C.white },
  primary: { backgroundColor: C.primary },
});

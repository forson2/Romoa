import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Linking, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { api, errorMessage } from '../../src/api';
import { STATUS, money, shortDate } from '../../src/format';
import type { BookingDetail } from '../../src/types';
import { Button, C, Card, ErrorState, FadeIn, H1, H3, Loading, RoundButton, Row, Screen, T, haptic } from '../../src/ui';
import { useAsync } from '../../src/useAsync';
import { dialog } from '../../src/dialog';
import { useApprox } from '../../src/currency';
import { messagePlace } from '../../src/messages';

const CONFETTI = ['#2563EB', '#38BDF8', '#F59E0B', '#15803D', '#F472B6'];

function Celebrate() {
  const pop = useRef(new Animated.Value(0)).current;
  const fall = useRef(CONFETTI.flatMap(() => [0, 1, 2, 3]).map(() => new Animated.Value(0))).current;
  const spots = useRef(fall.map(() => ({ x: Math.random() * 340 - 170, delay: Math.random() * 400, spin: Math.random() > 0.5 ? 1 : -1 }))).current;

  useEffect(() => {
    haptic.success();
    Animated.spring(pop, { toValue: 1, useNativeDriver: true, speed: 10, bounciness: 14 }).start();
    Animated.parallel(
      fall.map((v, i) =>
        Animated.timing(v, { toValue: 1, duration: 1600 + (i % 5) * 220, delay: spots[i].delay, easing: Easing.in(Easing.quad), useNativeDriver: true }),
      ),
    ).start();
  }, [pop, fall, spots]);

  return (
    <View style={styles.celebrate} pointerEvents="none">
      {fall.map((v, i) => (
        <Animated.View
          key={i}
          style={[
            styles.confetti,
            {
              backgroundColor: CONFETTI[i % CONFETTI.length],
              transform: [
                { translateX: spots[i].x },
                { translateY: v.interpolate({ inputRange: [0, 1], outputRange: [-40, 520] }) },
                { rotate: v.interpolate({ inputRange: [0, 1], outputRange: ['0deg', `${spots[i].spin * 540}deg`] }) },
              ],
              opacity: v.interpolate({ inputRange: [0, 0.8, 1], outputRange: [1, 1, 0] }),
            },
          ]}
        />
      ))}
      <Animated.View style={[styles.checkOuter, { transform: [{ scale: pop }], opacity: pop }]}>
        <View style={styles.checkInner}>
          <Ionicons name="checkmark" size={44} color={C.white} />
        </View>
      </Animated.View>
    </View>
  );
}

function useCountdown(until: string | null): string | null {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!until) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [until]);
  if (!until) return null;
  const left = Math.max(0, new Date(until).getTime() - now);
  const m = Math.floor(left / 60000);
  const s = Math.floor((left % 60000) / 1000);
  return `${m}:${String(s).padStart(2, '0')}`;
}

export default function BookingScreen() {
  const approx = useApprox();
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const booking = useAsync(() => api.booking(id), [id]);
  const [busy, setBusy] = useState<'pay' | 'cancel' | null>(null);
  const [justPaid, setJustPaid] = useState(false);
  const countdown = useCountdown(booking.data?.status === 'pending_payment' ? booking.data.expires_at : null);

  if (booking.loading) return <Loading />;
  if (booking.error || !booking.data) {
    return (
      <View style={{ flex: 1, paddingTop: insets.top }}>
        <View style={{ padding: 20 }}>
          <RoundButton icon="chevron-back" label="Back" onPress={() => router.back()} />
        </View>
        <ErrorState message={booking.error?.message ?? 'Booking not found.'} onRetry={() => booking.reload()} />
      </View>
    );
  }
  const b: BookingDetail = booking.data;
  const status = STATUS[b.status];

  const pay = async () => {
    setBusy('pay');
    try {
      booking.setData(await api.payTest(b.id));
      setJustPaid(true);
    } catch (e) {
      dialog('Payment failed', errorMessage(e));
      booking.reload(true);
    } finally {
      setBusy(null);
    }
  };

  const cancel = () => {
    const paid = b.status === 'held';
    dialog(
      'Cancel this booking?',
      paid ? 'Any refund follows the stay’s cancellation policy. This cannot be undone.' : 'This cannot be undone.',
      [
        { text: 'Keep booking', style: 'cancel' },
        {
          text: 'Cancel booking',
          style: 'destructive',
          onPress: async () => {
            setBusy('cancel');
            try {
              const out = await api.cancel(b.id);
              booking.setData(out);
              if (paid) {
                dialog(
                  'Booking cancelled',
                  out.refund_cents > 0
                    ? `${money(out.refund_cents, out.currency)} is on its way back to you.`
                    : 'It was too late for a refund under this stay’s policy.',
                );
              }
            } catch (e) {
              dialog('Could not cancel', errorMessage(e));
            } finally {
              setBusy(null);
            }
          },
        },
      ],
    );
  };

  const confirmed = b.status === 'held' || b.status === 'checked_in';
  const waiting = b.status === 'held' && !b.accepted_at;
  const hoursLeft = b.answer_by ? Math.max(1, Math.round((new Date(b.answer_by).getTime() - Date.now()) / 3_600_000)) : 24;
  const openChat = () => messagePlace(b.business_id, (m) => dialog('Could not open the chat', m));

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <Screen bottomSpace={40} onRefresh={() => booking.reload(true)} refreshing={booking.refreshing}>
        <View style={styles.pad}>
          <View style={styles.top}>
            <RoundButton icon="chevron-back" label="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/profile'))} />
            <View style={[styles.status, { backgroundColor: status.bg }]}>
              <T size={13} weight="700" color={status.fg}>
                {status.label}
              </T>
            </View>
          </View>

          {justPaid ? <Celebrate /> : null}

          <FadeIn index={justPaid ? 4 : 0} style={{ gap: 6, alignItems: justPaid ? 'center' : 'flex-start' }}>
            <H1>{waiting ? 'Paid · waiting for a yes' : confirmed ? 'You’re all set' : b.status === 'pending_payment' ? 'Almost there' : b.decline_reason ? 'Not available' : 'Booking'}</H1>
            <T color={C.muted} style={{ textAlign: justPaid ? 'center' : 'left' }}>
              {b.business_name} · {b.room_name}
            </T>
          </FadeIn>

          {b.status === 'pending_payment' ? (
            <FadeIn index={1}>
              <Card style={styles.payCard}>
                <View style={styles.payHead}>
                  <Ionicons name="time-outline" size={22} color={C.amberInk} />
                  <T weight="600" style={{ flex: 1 }}>
                    Pay within {countdown ?? '15:00'} to keep this room.
                  </T>
                </View>
                <T size={13} color={C.muted}>
                  Romoa holds your money safely and pays the hotel only after your stay.
                </T>
                <Button title={`Pay ${money(b.total_cents, b.currency)} (test mode)`} icon="lock-closed" onPress={pay} loading={busy === 'pay'} />
              </Card>
            </FadeIn>
          ) : null}

          {waiting ? (
            <FadeIn index={1}>
              <Card style={[styles.payCard, { borderColor: C.softLine }]}>
                <View style={styles.payHead}>
                  <Ionicons name="hourglass-outline" size={22} color={C.primary} />
                  <T weight="600" style={{ flex: 1 }}>
                    {b.business_name} answers within {hoursLeft} h.
                  </T>
                </View>
                <T size={13} color={C.muted}>
                  If they can't take you, or don't answer in time, you get all your money back at once.
                </T>
              </Card>
            </FadeIn>
          ) : null}

          {b.decline_reason ? (
            <FadeIn index={1}>
              <Card style={[styles.payCard, { borderColor: C.line }]}>
                <T weight="600">
                  {b.business_name} couldn't take this booking ({b.decline_reason.toLowerCase()}).
                </T>
                <T size={13} color={C.muted}>
                  You were refunded {money(b.refund_cents, b.currency)}. Similar stays that fit you are on the Book tab.
                </T>
                <Button title="Find another stay" kind="ghost" onPress={() => router.navigate('/book')} />
              </Card>
            </FadeIn>
          ) : null}

          {b.checkin_code && b.status === 'held' ? (
            <FadeIn index={1}>
              <View style={styles.code}>
                <T size={12} weight="700" color="#BFDBFE" style={{ letterSpacing: 0.6 }}>
                  YOUR CHECK-IN CODE
                </T>
                <T size={40} weight="700" color={C.white} style={{ letterSpacing: 12 }}>
                  {b.checkin_code}
                </T>
                <T size={13} color="#DBEAFE" style={{ textAlign: 'center' }}>
                  Show this at reception when you arrive. Only share it in person.
                </T>
              </View>
            </FadeIn>
          ) : null}

          {b.status !== 'pending_payment' && b.status !== 'expired' ? (
            <FadeIn index={2} style={{ gap: 10 }}>
              <Button title={`Message ${b.business_name}${b.unread ? ` · ${b.unread} new` : ''}`} kind="ghost" icon="chatbubble-ellipses-outline" onPress={openChat} />
              {b.business_phone ? (
                <View style={{ flexDirection: 'row', gap: 10 }}>
                  <Button
                    title="Call"
                    kind="ghost"
                    icon="call-outline"
                    style={{ flex: 1 }}
                    onPress={() => Linking.openURL(`tel:${b.business_phone}`).catch(() => undefined)}
                  />
                  {b.business_whatsapp ? (
                    <Button
                      title="WhatsApp"
                      kind="ghost"
                      icon="logo-whatsapp"
                      style={{ flex: 1 }}
                      onPress={() =>
                        Linking.openURL(`https://wa.me/${(b.business_phone ?? '').replace(/\D/g, '')}`).catch(() => undefined)
                      }
                    />
                  ) : null}
                </View>
              ) : null}
            </FadeIn>
          ) : null}

          <FadeIn index={2}>
            <Card style={styles.details}>
              <Row label="Check-in" value={shortDate(b.check_in)} />
              <Row label="Check-out" value={shortDate(b.check_out)} />
              <Row label="Nights" value={String(b.nights)} />
              <Row label="Guests" value={String(b.guests)} />
              <Row label={`Room · ${b.nights} night${b.nights > 1 ? 's' : ''}`} value={money(b.total_cents - b.extras_cents, b.currency)} />
              {b.extras.map((e) => (
                <Row key={e.extra_id} label={e.name} value={money(e.price_cents, b.currency)} />
              ))}
              <Row label="Total" value={money(b.total_cents, b.currency)} strong />
              {approx(b.total_cents, b.currency) ? <Row label="In your money" value={approx(b.total_cents, b.currency) as string} /> : null}
              {b.refund_cents > 0 ? <Row label="Refunded to you" value={money(b.refund_cents, b.currency)} strong /> : null}
              <View style={styles.refRow}>
                <T color={C.muted}>Booking ref</T>
                <View style={styles.ref}>
                  <Ionicons name="shield-checkmark" size={16} color={C.green} />
                  <T weight="700">{b.ref}</T>
                </View>
              </View>
            </Card>
          </FadeIn>

          {confirmed && !waiting ? (
            <FadeIn index={3}>
              <View style={styles.tip}>
                <Ionicons name="lock-closed" size={18} color={C.blueDark} />
                <T size={13} color="#1E293B" style={{ flex: 1, lineHeight: 19 }}>
                  Your payment is held by Romoa. The hotel is paid after your stay. If they don’t honour your booking, you get a full refund.
                </T>
              </View>
            </FadeIn>
          ) : null}

          <FadeIn index={4} style={{ gap: 12 }}>
            <H3>Timeline</H3>
            {b.events.map((ev, i) => (
              <View key={`${ev.at}-${i}`} style={styles.event}>
                <View style={[styles.eventDot, i === b.events.length - 1 ? { backgroundColor: C.blue } : null]} />
                <View style={{ flex: 1 }}>
                  <T weight="600">{STATUS[ev.to_status].label}</T>
                  <T size={13} color={C.muted}>
                    {new Date(ev.at).toLocaleString()}
                  </T>
                </View>
              </View>
            ))}
          </FadeIn>

          {b.status === 'pending_payment' || b.status === 'held' ? (
            <FadeIn index={5}>
              <Button title="Cancel booking" kind="ghost" icon="close-circle-outline" onPress={cancel} loading={busy === 'cancel'} />
            </FadeIn>
          ) : null}
          {b.status === 'held' || b.status === 'checked_in' || b.status === 'completed' || b.refund_cents > 0 ? (
            <FadeIn index={6}>
              <Button title="Problem with this booking?" kind="ghost" icon="flag-outline" onPress={() => router.push(`/dispute/${b.id}` as never)} />
            </FadeIn>
          ) : null}
        </View>
      </Screen>
    </View>
  );
}

const styles = StyleSheet.create({
  pad: { paddingHorizontal: 20, gap: 18 },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  status: { paddingHorizontal: 12, height: 30, borderRadius: 999, justifyContent: 'center' },
  celebrate: { height: 150, alignItems: 'center', justifyContent: 'center' },
  confetti: { position: 'absolute', top: 0, left: '50%', width: 8, height: 14, borderRadius: 2 },
  checkOuter: { width: 112, height: 112, borderRadius: 56, backgroundColor: 'rgba(21,128,61,0.12)', alignItems: 'center', justifyContent: 'center' },
  checkInner: { width: 80, height: 80, borderRadius: 40, backgroundColor: C.green, alignItems: 'center', justifyContent: 'center' },
  payCard: { padding: 18, gap: 12, borderWidth: 1, borderColor: C.amberSoft },
  payHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  details: { paddingHorizontal: 18, paddingVertical: 4 },
  refRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 13 },
  ref: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  code: { padding: 20, borderRadius: 22, backgroundColor: '#1E3A8A', alignItems: 'center', gap: 6 },
  tip: { flexDirection: 'row', gap: 10, padding: 14, borderRadius: 16, backgroundColor: C.soft, borderWidth: 1, borderColor: C.softLine },
  event: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  eventDot: { width: 12, height: 12, borderRadius: 6, backgroundColor: C.line, marginTop: 5 },
});

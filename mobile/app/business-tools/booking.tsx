import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';

import { api, errorMessage } from '../../src/api';
import { RequestCard } from '../../src/bizkit';
import { NEED_LABEL, cash, shortDates } from '../../src/business';
import { CheckInSheet } from '../../src/CheckInSheet';
import { dialog } from '../../src/dialog';
import { isoDate } from '../../src/format';
import { H as C } from '../../src/host';
import { AMBER, BackRow, HAIR, HButton, HCard, INK3, Label, Line, RoundIcon, hostPad } from '../../src/hostKit';
import type { GuestBooking, Need } from '../../src/types';
import { ErrorState, FadeIn, type IconName, PressableScale, Screen, Skeleton, T, haptic, smooth, useToast } from '../../src/ui';

const day = (iso: string) => new Date(`${iso}T00:00:00`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
const clock = (t: string | null | undefined, fallback: string) => (t ? t.slice(0, 5) : fallback);
const extraIcon = (name: string): IconName =>
  /pickup|driver|transfer|taxi/i.test(name) ? 'car-outline' : /break|chef|dinner|food/i.test(name) ? 'restaurant-outline' : /spa|massage/i.test(name) ? 'flower-outline' : /laundry/i.test(name) ? 'shirt-outline' : /tour|trip|boat/i.test(name) ? 'compass-outline' : 'add-circle-outline';

const PROBLEMS = ['Guest was rude or threatening', 'Damage to the room', 'Asked to pay outside Romoa', 'Something else'];

/** Where the booking stands today, in a few words. */
function standing(b: GuestBooking, today: string): { label: string; bg: string; ink: string } {
  if (b.status === 'checked_in') return { label: b.check_out <= today ? 'Leaves today' : 'Checked in', bg: C.greenSoft, ink: C.green };
  if (b.status === 'completed') return { label: 'Stayed', bg: '#EFEDE9', ink: C.body };
  if (b.status === 'held' && !b.accepted_at) return { label: 'Waiting for your answer', bg: C.amberSoft, ink: C.amberInk };
  if (b.status === 'held') {
    const at = clock(b.check_in_time, '14:00');
    return { label: b.check_in === today ? `Arrives today ${at}` : b.check_in < today ? 'Not checked in yet' : `Arrives ${day(b.check_in)}`, bg: C.soft, ink: C.primary };
  }
  return { label: b.no_show ? 'No-show' : b.decline_reason ? 'Declined' : 'Cancelled', bg: C.redSoft, ink: C.redDark };
}

export default function HostBooking() {
  const { id, checkin } = useLocalSearchParams<{ id: string; checkin?: string }>();
  const toast = useToast();
  const [b, setB] = useState<GuestBooking | null>(null);
  const [met, setMet] = useState<Need[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  const [justIn, setJustIn] = useState(false);
  const today = isoDate(new Date());

  const load = useCallback(async () => {
    setError(null);
    try {
      const found = (await api.biz.bookings()).find((x) => x.id === id);
      if (!found) return setError('This booking is not on your list any more.');
      setB(found);
      // What the room says it meets. Only the owner can read it; the team sees the needs without ticks.
      api.biz
        .listing(found.business_id)
        .then((s) => setMet(s.rooms.find((r) => r.id === found.room_id)?.needs ?? s.needs_supported))
        .catch(() => setMet(null));
    } catch (e) {
      setError(errorMessage(e));
    }
  }, [id]);
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const canCheckIn = !!b && b.status === 'held' && !!b.accepted_at && b.check_in <= today;
  useEffect(() => {
    if (checkin && canCheckIn) setAsking(true);
  }, [checkin, canCheckIn]);

  const update = (next: GuestBooking) => {
    smooth();
    setB((old) => (old ? { ...old, ...next } : next));
  };
  const chat = async () => {
    if (!b) return;
    try {
      const c = await api.biz.bookingConversation(b.id);
      router.push({ pathname: '/chat/[id]', params: { id: c.conversation_id, as: 'business', title: b.guest_name, booking: b.id } });
    } catch (e) {
      toast(errorMessage(e), 'error');
    }
  };

  if (!b)
    return (
      <Screen background={C.page} bottomSpace={60}>
        <View style={hostPad}>
          <BackRow title="Booking" home="/business/bookings" />
          {error ? <ErrorState message={error} onRetry={load} /> : <Skeleton style={{ height: 420, borderRadius: 14 }} />}
        </View>
      </Screen>
    );

  const first = b.guest_name.split(' ')[0];
  const where = standing(b, today);
  const extras = b.extras ?? [];
  const nightsCents = b.total_cents - b.extras_cents;
  const flat = b.room_price_cents * b.nights === nightsCents;
  const pct = b.total_cents ? Math.round((b.fee_cents / b.total_cents) * 100) : 10;
  const missing = met ? b.guest_needs.filter((n) => !met.includes(n)) : [];
  const live = b.status === 'held' || b.status === 'checked_in' || b.status === 'completed';
  const money = (c: number) => cash(c, b.currency);

  const noShow = () => {
    setAsking(false);
    // Let the sheet slide away first: a phone shows one pop-up at a time.
    setTimeout(() => dialog(`${first} didn't come?`, 'The booking closes as a no-show and your cancellation rule applies.', [
      { text: 'Go back', style: 'cancel' },
      {
        text: "They didn't come",
        style: 'destructive',
        onPress: async () => {
          try {
            update(await api.biz.noShow(b.id));
            toast('Marked as a no-show');
          } catch (e) {
            toast(errorMessage(e), 'error');
          }
        },
      },
    ]), 320);
  };
  const checkOut = async () => {
    try {
      update(await api.biz.complete(b.id));
      haptic.success();
      toast(`${first} is checked out`);
    } catch (e) {
      toast(errorMessage(e), 'error');
    }
  };
  const report = () =>
    dialog('What went wrong?', "Romoa's team reads every report within a day.", [
      ...PROBLEMS.map((p) => ({
        text: p,
        onPress: async () => {
          try {
            await api.biz.report(b.id, p);
            toast('Sent to Romoa');
          } catch (e) {
            toast(errorMessage(e), 'error');
          }
        },
      })),
      { text: 'Cancel', style: 'cancel' as const },
    ]);
  const change = () =>
    dialog('Change dates or room', `Agree the new dates with ${first} first. If the price changes, Romoa's help team moves the booking for you.`, [
      { text: 'Close', style: 'cancel' },
      { text: `Message ${first}`, onPress: chat },
    ]);

  return (
    <View style={{ flex: 1, backgroundColor: C.page }}>
      <Screen background={C.page} bottomSpace={48}>
        <View style={hostPad}>
          <FadeIn>
            <BackRow title={`Booking #${b.ref}`} home="/business/bookings" right={<RoundIcon icon="chatbubble-outline" label={`Message ${first}`} onPress={chat} dot={b.unread > 0} />} />
          </FadeIn>

          <FadeIn index={1} style={styles.who}>
            <View style={styles.face}>
              <T size={21} weight="700" color={C.primary}>
                {b.guest_name.trim().charAt(0).toUpperCase()}
              </T>
            </View>
            <View style={{ flex: 1, gap: 4 }}>
              <T size={26} weight="700" style={{ letterSpacing: -0.6, lineHeight: 31 }}>
                {b.guest_name}
              </T>
              <T size={13.5} color={C.body}>
                {b.guest_verified ? 'Verified guest' : 'Guest'} · {b.guest_trips ? `${b.guest_trips} ${b.guest_trips === 1 ? 'trip' : 'trips'} with Romoa` : 'first trip with Romoa'}
              </T>
            </View>
          </FadeIn>

          <FadeIn index={2} style={styles.pills}>
            <View style={[styles.status, { backgroundColor: where.bg }]}>
              <T size={13} weight="600" color={where.ink}>
                {where.label}
              </T>
            </View>
            {live ? (
              <View style={styles.paid}>
                <T size={11.5} weight="600" color={C.green}>
                  Paid
                </T>
              </View>
            ) : null}
          </FadeIn>

          {justIn ? (
            <FadeIn style={styles.done}>
              <Ionicons name="checkmark" size={22} color={C.green} />
              <T size={14.5} color="#145C3C" style={{ flex: 1, lineHeight: 20 }}>
                <T size={14.5} weight="700" color="#145C3C">
                  {first} is checked in.
                </T>{' '}
                {money(b.payout_cents)} goes out in Friday's payout.
              </T>
            </FadeIn>
          ) : b.status === 'held' && !b.accepted_at ? (
            <RequestCard booking={b} onDone={update} />
          ) : live && b.status !== 'completed' ? (
            <FadeIn index={3} style={{ flexDirection: 'row', gap: 8 }}>
              {canCheckIn ? (
                <HButton title="Check in with code" icon="key-outline" onPress={() => setAsking(true)} outer={{ flex: 1 }} />
              ) : b.status === 'checked_in' && b.check_out <= today ? (
                <HButton title={`Check ${first} out`} icon="exit-outline" onPress={checkOut} outer={{ flex: 1 }} />
              ) : (
                <HButton title={`Message ${first}`} kind="plain" icon="chatbubble-outline" onPress={chat} outer={{ flex: 1 }} />
              )}
              {b.guest_phone ? <HButton title="Call" kind="plain" icon="call-outline" onPress={() => Linking.openURL(`tel:${b.guest_phone?.replace(/[^+\d]/g, '')}`)} /> : null}
            </FadeIn>
          ) : null}

          {b.dispute_status ? (
            <PressableScale onPress={() => router.push(`/business-dispute/${b.id}` as never)} accessibilityRole="button" style={[styles.done, { backgroundColor: b.dispute_status === 'open' ? C.redSoft : '#EFEDE9' }]}>
              <Ionicons name="flag-outline" size={18} color={b.dispute_status === 'open' ? C.redDark : C.body} />
              <T size={13.5} weight="600" color={b.dispute_status === 'open' ? C.redDark : C.body} style={{ flex: 1 }}>
                {b.dispute_status === 'open' ? 'The guest reported a problem. Tell us your side.' : b.dispute_status === 'answered' ? 'Problem report · Romoa is deciding' : 'Problem report · decided'}
              </T>
              <Ionicons name="chevron-forward" size={16} color={C.body} />
            </PressableScale>
          ) : null}

          <FadeIn index={4} style={{ gap: 8 }}>
            <Label>Stay</Label>
            <HCard>
              {(
                [
                  ['Check-in', `${day(b.check_in)} · from ${clock(b.check_in_time, '14:00')}`],
                  ['Check-out', `${day(b.check_out)} · by ${clock(b.check_out_time, '11:00')}`],
                  ['Room', b.room_name],
                  ['Guests', `${b.guests} ${b.guests === 1 ? 'guest' : 'guests'}`],
                ] as const
              ).map(([k, v], i) => (
                <Line key={k} last={i === 3} style={{ justifyContent: 'space-between' }}>
                  <T size={14.5} color={INK3}>
                    {k}
                  </T>
                  <T size={14.5} weight="600" style={{ flexShrink: 1, textAlign: 'right' }}>
                    {v}
                  </T>
                </Line>
              ))}
            </HCard>
          </FadeIn>

          {b.guest_needs.length ? (
            <FadeIn index={5} style={{ gap: 8 }}>
              <Label>{!met ? 'Their needs' : missing.length ? `Their needs · ${missing.length} to talk about` : 'Their needs · all met'}</Label>
              <HCard>
                {b.guest_needs.map((n, i) => {
                  const ok = !missing.includes(n);
                  return (
                    <Line key={n} last={i === b.guest_needs.length - 1} style={{ gap: 10, paddingVertical: 10 }}>
                      <View style={[styles.tick, { backgroundColor: ok ? C.greenSoft : C.amberSoft }]}>
                        <Ionicons name={ok ? 'checkmark' : 'help'} size={13} color={ok ? C.green : AMBER} />
                      </View>
                      <T size={14.5} style={{ flex: 1 }}>
                        <T size={14.5} weight="600">
                          {NEED_LABEL[n]}
                        </T>
                        {met ? (
                          <T size={14.5} color={INK3}>
                            {ok ? ` · ${b.room_name} meets this` : ` · not listed for this room`}
                          </T>
                        ) : null}
                      </T>
                    </Line>
                  );
                })}
              </HCard>
            </FadeIn>
          ) : null}

          {extras.length ? (
            <FadeIn index={6} style={{ gap: 8 }}>
              <Label>Extras</Label>
              <HCard style={{ paddingVertical: 2 }}>
                {extras.map((x, i) => (
                  <Line key={x.name} last={i === extras.length - 1} style={{ paddingVertical: 13 }}>
                    <View style={styles.tile}>
                      <Ionicons name={extraIcon(x.name)} size={18} color={C.primary} />
                    </View>
                    <View style={{ flex: 1, gap: 2 }}>
                      <T size={15} weight="600">
                        {x.name}
                      </T>
                      <T size={13} color={INK3}>
                        Booked with the room
                      </T>
                    </View>
                    <T size={14.5} weight="700">
                      {money(x.price_cents)}
                    </T>
                  </Line>
                ))}
              </HCard>
            </FadeIn>
          ) : null}

          <FadeIn index={7} style={{ gap: 8 }}>
            <Label>Money</Label>
            <HCard style={{ paddingVertical: 10 }}>
              <Money label={flat ? `${b.nights} ${b.nights === 1 ? 'night' : 'nights'} × ${money(b.room_price_cents)}` : `${b.nights} ${b.nights === 1 ? 'night' : 'nights'}, with deals and busy days`} value={money(nightsCents)} />
              {extras.map((x) => (
                <Money key={x.name} label={x.name} value={money(x.price_cents)} />
              ))}
              {b.refund_cents ? <Money label="Refunded to the guest" value={`− ${money(b.refund_cents)}`} faint /> : null}
              {b.fee_cents ? <Money label={`Romoa fee (${pct}%)`} value={`− ${money(b.fee_cents)}`} faint /> : null}
              <View style={styles.rule} />
              <View style={styles.total}>
                <T size={15} weight="600">
                  You get
                </T>
                <T size={24} weight="700" style={{ letterSpacing: -0.5 }}>
                  {money(b.payout_cents)}
                </T>
              </View>
              <T size={12.5} color={INK3} style={{ paddingBottom: 6 }}>
                {b.status === 'held'
                  ? `Released when you check ${first} in with their code.`
                  : b.status === 'checked_in' || b.status === 'completed'
                    ? 'Released. It goes out in a Friday payout.'
                    : 'This booking is closed.'}
              </T>
            </HCard>
          </FadeIn>

          <FadeIn index={8} style={{ gap: 12, alignItems: 'flex-start' }}>
            {b.status === 'held' ? <TextLink label="Change dates or room" onPress={change} /> : null}
            <TextLink label="Report a problem with this booking" onPress={report} />
          </FadeIn>
          <T size={12} color={INK3}>
            {b.business_name} · {shortDates(b.check_in, b.check_out)}
          </T>
        </View>
      </Screen>
      <CheckInSheet
        booking={b}
        visible={asking}
        onClose={() => setAsking(false)}
        onNoShow={noShow}
        onDone={(next) => {
          setAsking(false);
          setJustIn(true);
          update(next);
        }}
      />
    </View>
  );
}

function Money({ label, value, faint }: { label: string; value: string; faint?: boolean }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12, paddingVertical: 6 }}>
      <T size={14.5} color={faint ? INK3 : C.ink} style={{ flex: 1 }}>
        {label}
      </T>
      <T size={14.5} color={faint ? INK3 : C.ink}>
        {value}
      </T>
    </View>
  );
}

function TextLink({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <PressableScale onPress={onPress} accessibilityRole="link">
      <T size={13.5} weight="600" color={C.primary}>
        {label}
      </T>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  who: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  face: { width: 56, height: 56, borderRadius: 28, backgroundColor: C.soft, alignItems: 'center', justifyContent: 'center' },
  pills: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  status: { height: 28, paddingHorizontal: 11, borderRadius: 14, justifyContent: 'center' },
  paid: { height: 22, paddingHorizontal: 8, borderRadius: 11, backgroundColor: C.greenSoft, justifyContent: 'center' },
  done: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 14, borderRadius: 14, backgroundColor: C.greenSoft },
  tick: { width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  tile: { width: 38, height: 38, borderRadius: 10, backgroundColor: C.soft, alignItems: 'center', justifyContent: 'center' },
  rule: { height: 1, backgroundColor: HAIR, marginVertical: 6 },
  total: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', paddingTop: 4, paddingBottom: 8 },
});

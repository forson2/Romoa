// Pieces shared by the business screens: guest avatar and request card.
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { api, errorMessage } from './api';
import { NEED_LABEL, avatarColor, cash, hoursLeft, shortDates } from './business';
import type { GuestBooking } from './types';
import { Chip, FadeIn, PressableScale, T, haptic, smooth, useToast } from './ui';
import { H as C } from './host';

export function Avatar({ name, size = 42 }: { name: string; size?: number }) {
  return (
    <View style={[styles.avatar, { width: size, height: size, borderRadius: size / 2, backgroundColor: avatarColor(name) }]}>
      <T size={size * 0.38} weight="700" color={C.white}>
        {name.trim().charAt(0).toUpperCase()}
      </T>
    </View>
  );
}

export const needsText = (b: GuestBooking) => b.guest_needs.map((n) => NEED_LABEL[n]).join(' · ');

const REASONS = ['Fully booked', 'Dates closed', "Can't meet a need"];

/** A paid request the business must answer, with a countdown and a reason when saying no. */
export function RequestCard({ booking, onDone, onOpen }: { booking: GuestBooking; onDone: (b: GuestBooking) => void; onOpen?: () => void }) {
  const toast = useToast();
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const hours = hoursLeft(booking.answer_by);
  const first = booking.guest_name.split(' ')[0];
  const urgent = hours <= 4;

  const run = async (fn: () => Promise<GuestBooking>, ok: string) => {
    setBusy(true);
    try {
      const b = await fn();
      haptic.success();
      smooth();
      toast(ok);
      onDone(b);
    } catch (e) {
      toast(errorMessage(e), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={styles.card}>
      <PressableScale onPress={onOpen} haptic={onOpen ? 'tap' : false} scaleTo={onOpen ? 0.985 : 1} style={styles.row}>
        <Avatar name={booking.guest_name} />
        <View style={{ flex: 1, gap: 2 }}>
          <View style={styles.between}>
            <T weight="700">{booking.guest_name}</T>
            <T weight="700">{cash(booking.total_cents, booking.currency)}</T>
          </View>
          <T size={13} color={C.muted}>
            {booking.room_name} · {shortDates(booking.check_in, booking.check_out)} · {booking.nights} night{booking.nights > 1 ? 's' : ''}
          </T>
          {booking.guest_needs.length ? (
            <T size={12} weight="700" color={C.amberInk}>
              {needsText(booking)}
            </T>
          ) : null}
        </View>
      </PressableScale>
      <View style={styles.row}>
        <View style={styles.track}>
          <View style={[styles.fill, { width: `${Math.min(100, Math.round((hours / 24) * 100))}%`, backgroundColor: urgent ? C.red : C.amberInk }]} />
        </View>
        <T size={12} weight="700" color={urgent ? C.red : C.amberInk}>
          Answer within {hours} h
        </T>
      </View>
      {asking ? (
        <FadeIn style={styles.ask}>
          <T size={13} weight="700">
            Why are you saying no?
          </T>
          <T size={12} color={C.muted}>
            {first} gets a full refund and we show similar stays that fit.
          </T>
          <View style={styles.wrap}>
            {REASONS.map((r) => (
              <Chip key={r} small label={r} onPress={() => run(() => api.biz.decline(booking.id, r), `Declined · ${first} was refunded`)} />
            ))}
          </View>
          <PressableScale onPress={() => setAsking(false)}>
            <T size={13} weight="700" color={C.primary}>
              Keep the request
            </T>
          </PressableScale>
        </FadeIn>
      ) : (
        <View style={styles.row}>
          <PressableScale disabled={busy} onPress={() => { haptic.select(); smooth(); setAsking(true); }} outerStyle={{ flex: 1 }} style={[styles.btn, styles.ghost]}>
            <T weight="700">Decline</T>
          </PressableScale>
          <PressableScale disabled={busy} onPress={() => run(() => api.biz.accept(booking.id), `Accepted · ${first} was told`)} outerStyle={{ flex: 1 }} style={[styles.btn, styles.primary]}>
            <T weight="700" color={C.white}>
              {busy ? 'Saving…' : 'Accept'}
            </T>
          </PressableScale>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  avatar: { alignItems: 'center', justifyContent: 'center' },
  card: { padding: 14, borderRadius: 14, backgroundColor: C.white, borderWidth: 1, borderColor: C.line, gap: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  between: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  track: { flex: 1, height: 6, borderRadius: 3, backgroundColor: C.bg, overflow: 'hidden' },
  fill: { height: 6, borderRadius: 3 },
  ask: { padding: 12, borderRadius: 14, backgroundColor: C.bg, gap: 8 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  btn: { width: '100%', height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  ghost: { borderWidth: 1.5, borderColor: C.edge, backgroundColor: C.white },
  primary: { backgroundColor: C.primary },
});

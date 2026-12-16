import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AdminHeader, AdminScreen, O, OCard, SmallButton, Tag, when } from '../../src/admin';
import { api, errorMessage } from '../../src/api';
import { cash, shortDates } from '../../src/business';
import { dialog } from '../../src/dialog';
import { STATUS } from '../../src/format';
import type { AdminBookingDetail } from '../../src/types';
import { C, ErrorState, FadeIn, Loading, PressableScale, T, haptic, smooth, useToast } from '../../src/ui';

const SHARES = [25, 50, 100];

export default function AdminBooking() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const toast = useToast();
  const [b, setB] = useState<AdminBookingDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pct, setPct] = useState(50);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    try {
      const d = await api.admin.booking(id);
      smooth();
      setB(d);
    } catch (e) {
      setError(errorMessage(e));
    }
  }, [id]);
  useEffect(() => {
    load();
  }, [load]);

  const back = () => (router.canGoBack() ? router.back() : router.replace('/admin/bookings' as never));

  if (!b) {
    return (
      <View style={{ flex: 1, backgroundColor: O.bg }}>
        <AdminHeader title="Booking" onBack={back} />
        {error ? <ErrorState message={error} onRetry={load} /> : <Loading />}
      </View>
    );
  }

  const s = STATUS[b.status];
  const amount = pct === 100 ? b.refundable_cents : Math.round((b.refundable_cents * pct) / 100);
  const money = (c: number) => cash(c, b.currency);

  const refund = () =>
    dialog(
      `Refund ${money(amount)}?`,
      `${b.guest} gets ${money(amount)} back${b.paid_with ? ` to their ${b.paid_with}` : ''}. ${b.place}'s payout drops by the same. ` +
        (pct === 100 ? 'The booking ends as refunded. ' : 'The booking carries on. ') +
        'Both get an email. This cannot be undone here.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: `Refund ${money(amount)}`,
          style: 'destructive',
          onPress: async () => {
            setBusy(true);
            try {
              const d = await api.admin.refund(b.id, amount);
              haptic.success();
              smooth();
              setB(d);
              toast(`Refunded ${money(amount)}`);
            } catch (e) {
              dialog('Could not refund', errorMessage(e));
            } finally {
              setBusy(false);
            }
          },
        },
      ],
    );

  return (
    <AdminScreen bottomSpace={40}>
      <AdminHeader title={b.ref} sub={`${b.guest} · ${b.place}`} onBack={back} right={<Tag label={s.label} bg={s.bg} ink={s.fg} />} />
      <View style={{ padding: 20, gap: 14 }}>
        <FadeIn style={styles.grid}>
          {[
            ['Guest', `${b.guest}\n${b.guest_email}`],
            ['Place', b.place],
            ['Dates', shortDates(b.check_in, b.check_out)],
            ['Paid', `${money(b.total_cents)}${b.paid_with ? ` · ${b.paid_with}` : ''}`],
            ['Refunded', money(b.refund_cents)],
            ['Romoa fee · payout', `${money(b.fee_cents)} · ${money(b.payout_cents)}`],
          ].map(([k, v]) => (
            <View key={k} style={styles.fact}>
              <T size={11} weight="700" color={C.faint}>
                {k}
              </T>
              <T size={13} weight="700">
                {v}
              </T>
            </View>
          ))}
        </FadeIn>

        <FadeIn index={1}>
          <OCard style={{ padding: 16, gap: 10 }}>
            <T size={15} weight="700">
              What happened
            </T>
            {b.events.length === 0 ? (
              <T size={13} color={C.muted}>
                No steps recorded.
              </T>
            ) : (
              b.events.map((e, i) => (
                <View key={i} style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
                  <View style={styles.dot} />
                  <T size={13} color={C.body} style={{ flex: 1 }}>
                    {e.text}
                  </T>
                  <T size={11} color={C.slate}>
                    {when(e.at)}
                  </T>
                </View>
              ))
            )}
          </OCard>
        </FadeIn>

        {b.can_refund ? (
          <FadeIn index={2}>
            <OCard style={{ padding: 16, gap: 12 }}>
              <T size={15} weight="700">
                Refund the guest
              </T>
              <T size={12} color={C.muted}>
                {money(b.refundable_cents)} can still be refunded.
              </T>
              <View style={{ flexDirection: 'row', gap: 6 }}>
                {SHARES.map((p) => {
                  const on = pct === p;
                  const c = p === 100 ? b.refundable_cents : Math.round((b.refundable_cents * p) / 100);
                  return (
                    <PressableScale
                      key={p}
                      onPress={() => setPct(p)}
                      accessibilityRole="radio"
                      accessibilityState={{ selected: on }}
                      outerStyle={{ flex: 1 }}
                      style={[styles.share, on ? styles.shareOn : null]}
                    >
                      <T size={12} weight="700" color={on ? '#991B1B' : C.ink}>
                        {p === 100 ? 'All' : `${p}%`}
                      </T>
                      <T size={12} weight="600" color={on ? '#991B1B' : C.muted}>
                        {money(c)}
                      </T>
                    </PressableScale>
                  );
                })}
              </View>
              <SmallButton label={`Refund ${money(amount)}`} tone="red" onPress={refund} disabled={busy || amount <= 0} />
            </OCard>
          </FadeIn>
        ) : null}
      </View>
    </AdminScreen>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  fact: { width: '48%', flexGrow: 1, padding: 12, borderRadius: 14, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: C.line, gap: 2 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: C.primary },
  share: { minHeight: 50, borderRadius: 12, borderWidth: 1.5, borderColor: C.edge, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
  shareOn: { borderColor: C.red, backgroundColor: '#FEF2F2' },
});

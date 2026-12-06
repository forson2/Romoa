import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Share, StyleSheet, TextInput, View } from 'react-native';

import { api, errorMessage } from '../../src/api';
import { cash, shortDates } from '../../src/business';
import type { Earnings } from '../../src/types';
import { C, Card, ErrorState, FadeIn, H1, PressableScale, Screen, Segmented, Skeleton, T, haptic, smooth, useToast } from '../../src/ui';

const day = (iso: string) => new Date(`${iso}T00:00:00`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });

export default function BizEarnings() {
  const toast = useToast();
  const [data, setData] = useState<Earnings | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [period, setPeriod] = useState<'months' | 'weeks'>('months');
  const [refundsOpen, setRefundsOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [method, setMethod] = useState<'mpesa' | 'bank'>('mpesa');
  const [account, setAccount] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [sharing, setSharing] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    try {
      const e = await api.biz.earnings();
      smooth();
      setData(e);
      if (e.payout.method) setMethod(e.payout.method);
    } catch (e) {
      setError(errorMessage(e));
    }
  }, []);
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const savePayout = async () => {
    try {
      const p = await api.biz.setPayout(method, account);
      haptic.success();
      smooth();
      setData((d) => (d ? { ...d, payout: p } : d));
      setEditing(false);
      setAccount('');
      toast('Payout details saved');
    } catch (e) {
      toast(errorMessage(e), 'error');
    }
  };

  const shareStatement = async () => {
    setSharing(true);
    try {
      const csv = await api.biz.statement();
      await Share.share({ title: `Romoa statement · ${data?.month_label ?? ''}`, message: csv });
    } catch (e) {
      toast(errorMessage(e), 'error');
    } finally {
      setSharing(false);
    }
  };

  const bars = data ? (period === 'months' ? data.months : data.weeks) : [];
  const max = Math.max(1, ...bars.map((b) => b.cents));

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
          <H1>Earnings</H1>
          <T color={C.muted}>Guests pay through Romoa's payment partner</T>
        </FadeIn>

        {error && !data ? (
          <ErrorState message={error} onRetry={load} />
        ) : !data ? (
          <View style={{ gap: 12 }}>
            <Skeleton style={{ height: 190 }} />
            <Skeleton style={{ height: 220 }} />
          </View>
        ) : (
          <>
            <FadeIn index={1} style={styles.hero}>
              <T size={13} weight="700" color="#BFDBFE">
                Ready to pay out
              </T>
              <T size={36} weight="700" color={C.white}>
                {cash(data.ready_cents, data.currency)}
              </T>
              <T size={13} color="#DBEAFE">
                {data.next_payout ? `Next payout ${day(data.next_payout)}` : 'Nothing waiting right now'}
                {data.payout.masked ? ` to ${data.payout.masked}` : ''}
              </T>
              {editing || !data.payout.method ? (
                <View style={{ gap: 8 }}>
                  <View style={styles.row}>
                    {(['mpesa', 'bank'] as const).map((m) => (
                      <PressableScale key={m} onPress={() => setMethod(m)} style={[styles.method, method === m && styles.methodOn]}>
                        <T weight="700" color={method === m ? C.primary : C.white}>
                          {method === m ? '✓ ' : ''}
                          {m === 'mpesa' ? 'M-Pesa' : 'Bank'}
                        </T>
                      </PressableScale>
                    ))}
                  </View>
                  <TextInput
                    value={account}
                    onChangeText={setAccount}
                    placeholder={method === 'mpesa' ? 'M-Pesa number, e.g. 0712 345 678' : 'Bank name and account number'}
                    placeholderTextColor="#93C5FD"
                    keyboardType={method === 'mpesa' ? 'phone-pad' : 'default'}
                    style={styles.heroField}
                  />
                  <PressableScale onPress={savePayout} disabled={account.trim().length < 4} style={[styles.save, account.trim().length < 4 && { opacity: 0.6 }]}>
                    <T weight="700" color={C.primary}>
                      Save payout details
                    </T>
                  </PressableScale>
                </View>
              ) : (
                <PressableScale onPress={() => { smooth(); setEditing(true); }}>
                  <T size={13} weight="700" color={C.white}>
                    Change where we send your money ›
                  </T>
                </PressableScale>
              )}
              <T size={12} color="#BFDBFE">
                Money for a booking is released after the guest checks in, and paid out the Friday after.
              </T>
            </FadeIn>

            <Card style={{ padding: 16, gap: 14 }}>
              <View style={styles.between}>
                <View>
                  <T weight="700">{period === 'months' ? 'Last 6 months' : 'Last 4 weeks'}</T>
                  <T size={13} color={C.muted}>
                    What you earned, after fees
                  </T>
                </View>
                <View style={{ width: 150 }}>
                  <Segmented<'months' | 'weeks'>
                    value={period}
                    onChange={(p) => {
                      smooth();
                      setPeriod(p);
                    }}
                    options={[
                      { key: 'weeks', label: 'Weeks' },
                      { key: 'months', label: 'Months' },
                    ]}
                  />
                </View>
              </View>
              <View style={styles.chart}>
                {bars.map((b, i) => {
                  const last = i === bars.length - 1;
                  return (
                    <View key={b.label} style={styles.barCol}>
                      <T size={10} weight="700" color={last ? C.primary : C.muted}>
                        {b.cents ? cash(b.cents, data.currency) : ''}
                      </T>
                      <View style={[styles.bar, { height: Math.max(4, Math.round((b.cents / max) * 110)), backgroundColor: last ? C.primary : '#BFDBFE' }]} />
                      <T size={11} weight="700" color={C.muted}>
                        {b.label}
                      </T>
                    </View>
                  );
                })}
              </View>
            </Card>

            <Card style={{ padding: 16, gap: 10 }}>
              <T weight="700">{data.month_label} so far</T>
              <View style={styles.between}>
                <T color={C.muted}>{data.month_bookings} bookings</T>
                <T weight="700">{cash(data.month_gross_cents, data.currency)}</T>
              </View>
              {data.month_refund_cents ? (
                <PressableScale onPress={() => { smooth(); setRefundsOpen((v) => !v); }} style={styles.between}>
                  <T color={C.muted}>
                    Refunds · {data.month_refunds.length} <T weight="700" color={C.primary}>{refundsOpen ? '▴' : '▾'}</T>
                  </T>
                  <T weight="700" color={C.red}>
                    − {cash(data.month_refund_cents, data.currency)}
                  </T>
                </PressableScale>
              ) : null}
              {refundsOpen
                ? data.month_refunds.map((r) => (
                    <FadeIn key={`${r.guest_name}-${r.check_in}`} style={styles.refund}>
                      <T size={12} color={C.body}>
                        {r.guest_name} · {r.room_name} · {shortDates(r.check_in, r.check_out)}: {r.why} → {cash(r.cents, data.currency)}
                      </T>
                    </FadeIn>
                  ))
                : null}
              <View style={styles.between}>
                <T color={C.muted}>Romoa fee · {data.fee_percent}%</T>
                <T weight="700">− {cash(data.month_fee_cents, data.currency)}</T>
              </View>
              <View style={styles.line} />
              <View style={styles.between}>
                <T size={15} weight="700">
                  You earn
                </T>
                <T size={15} weight="700">
                  {cash(data.month_earn_cents, data.currency)}
                </T>
              </View>
              {data.waiting_count ? (
                <View style={[styles.between, styles.waiting]}>
                  <T size={13} color="#78350F">
                    Waiting for check-in · {data.waiting_count} guest{data.waiting_count > 1 ? 's' : ''}
                  </T>
                  <T size={13} weight="700" color="#78350F">
                    {cash(data.waiting_cents, data.currency)}
                  </T>
                </View>
              ) : null}
              <PressableScale onPress={shareStatement} disabled={sharing} style={styles.statement}>
                <T weight="700" color={C.white}>
                  {sharing ? 'Getting it…' : `⬇ ${data.month_label} statement`}
                </T>
              </PressableScale>
              <T size={12} color={C.faint}>
                Every booking, refund and fee as a spreadsheet file (CSV). Share it to email, WhatsApp or your files.
              </T>
            </Card>

            <View style={{ gap: 10 }}>
              <T size={19} weight="700">
                Payouts
              </T>
              <Card style={{ paddingVertical: 4 }}>
                {data.payouts.length === 0 ? (
                  <T color={C.muted} style={{ padding: 16 }}>
                    Your first payout shows here after a guest checks in.
                  </T>
                ) : (
                  data.payouts.map((p, i) => (
                    <View key={p.date} style={[styles.payout, i > 0 && styles.divider]}>
                      <View style={{ flex: 1 }}>
                        <T weight="700">{day(p.date)}</T>
                        <T size={12} color={C.muted}>
                          {data.payout.masked || 'Add payout details above'}
                        </T>
                      </View>
                      <View style={{ alignItems: 'flex-end' }}>
                        <T weight="700">{cash(p.cents, data.currency)}</T>
                        <T size={12} weight="700" color={p.sent ? C.green : C.amberInk}>
                          {p.sent ? '✓ Sent' : 'Scheduled'}
                        </T>
                      </View>
                    </View>
                  ))
                )}
              </Card>
              <T size={12} color={C.faint}>
                Payouts are sent by Romoa's licensed payment partner. Test mode shows the schedule only; no money moves.
              </T>
            </View>
          </>
        )}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  pad: { paddingHorizontal: 20, gap: 18 },
  hero: { padding: 18, borderRadius: 24, backgroundColor: '#1D4ED8', gap: 10 },
  row: { flexDirection: 'row', gap: 8 },
  method: { flex: 1, height: 42, borderRadius: 12, borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.35)', backgroundColor: 'rgba(255,255,255,0.12)', alignItems: 'center', justifyContent: 'center' },
  methodOn: { backgroundColor: C.white, borderColor: C.white },
  heroField: { height: 46, borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.12)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.35)', paddingHorizontal: 12, color: C.white, fontSize: 15 },
  save: { height: 44, borderRadius: 12, backgroundColor: C.white, alignItems: 'center', justifyContent: 'center' },
  between: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  chart: { height: 160, flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  barCol: { flex: 1, alignItems: 'center', justifyContent: 'flex-end', gap: 4 },
  bar: { width: '100%', borderTopLeftRadius: 8, borderTopRightRadius: 8 },
  refund: { padding: 10, borderRadius: 12, backgroundColor: C.bg },
  line: { height: 1, backgroundColor: C.line },
  waiting: { padding: 10, borderRadius: 12, backgroundColor: '#FFFBEB' },
  statement: { height: 46, borderRadius: 12, backgroundColor: C.primary, alignItems: 'center', justifyContent: 'center', marginTop: 4 },
  payout: { flexDirection: 'row', alignItems: 'center', padding: 14 },
  divider: { borderTopWidth: 1, borderTopColor: C.line },
});

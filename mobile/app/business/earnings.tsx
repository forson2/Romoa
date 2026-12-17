/** Money: what you earned, what Romoa is holding until guests check in, what's ready for payday and what was paid. */
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, Share, StyleSheet, TextInput, View } from 'react-native';

import { api, errorMessage } from '../../src/api';
import { cash } from '../../src/business';
import { PAYOUT_WAYS, type PayoutMethod, payoutProblem, payoutWay } from '../../src/payouts';
import type { MoneyData, MoneyRow } from '../../src/types';
import { C, ErrorState, FadeIn, H1, PressableScale, Screen, Skeleton, T, haptic, smooth, useToast } from '../../src/ui';

type Pot = 'held' | 'ready' | 'paid';
const POT: Record<Pot, { label: string; dot: string; title: string; sub: string }> = {
  held: { label: 'Romoa holds', dot: '#FDE68A', title: 'Money Romoa is holding', sub: "Guests paid, but haven't checked in yet. It's safe with Romoa." },
  ready: { label: 'Ready for you', dot: '#FFFFFF', title: 'Ready for your next payout', sub: 'Guests checked in. Paid to you every Friday.' },
  paid: { label: 'Paid to you', dot: '#86EFAC', title: 'Paid to you', sub: 'Sent on payday to where you get paid.' },
};
const STEPS = [
  ['Guest pays Romoa', 'When they book: card, PayPal, phone wallet or mobile money. Never cash.'],
  ['Romoa holds it safely', 'Until the guest arrives. If you cancel, the guest gets it back.'],
  ['Guest checks in', 'You tap Check in, or it happens on the day if nobody complains.'],
  ['Released to you', "Minus Romoa's fee."],
  ['Paid every Friday', 'To your bank, PayPal, debit card or mobile money.'],
];
const day = (iso: string) => new Date(`${iso}T00:00:00`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });

export default function BizMoney() {
  const toast = useToast();
  const [data, setData] = useState<MoneyData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pot, setPot] = useState<Pot>('held');
  const [open, setOpen] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [editing, setEditing] = useState(false);
  const [method, setMethod] = useState<PayoutMethod>('bank');
  const [account, setAccount] = useState('');

  const load = useCallback(async () => {
    setError(null);
    try {
      const m = await api.biz.money();
      smooth();
      setData(m);
      if (m.payout.method) setMethod(m.payout.method);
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
    const problem = payoutProblem(method, account);
    if (problem) return toast(problem, 'info');
    try {
      const p = await api.biz.setPayout(method, account.trim());
      haptic.success();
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

  const total = data ? data.pots.reduce((n, p) => n + p.cents, 0) : 0;
  const rows = data ? data.rows.filter((r) => (pot === 'held' ? r.state === 'held' || r.state === 'hold' : r.state === pot)) : [];
  const at = pot === 'held' ? 1 : pot === 'ready' ? 3 : 4;

  return (
    <Screen
      background={C.page}
      refreshing={refreshing}
      onRefresh={async () => {
        setRefreshing(true);
        await load();
        setRefreshing(false);
      }}
    >
      <View style={styles.pad}>
        <FadeIn style={{ gap: 2 }}>
          <H1>Money</H1>
          <T color={C.muted}>From the guest's payment to you, step by step</T>
        </FadeIn>

        {error && !data ? (
          <ErrorState message={error} onRetry={load} />
        ) : !data ? (
          <Skeleton style={{ height: 260, borderRadius: 24 }} />
        ) : (
          <>
            <FadeIn index={1} style={styles.hero}>
              <View>
                <T size={13} weight="700" color="#BFDBFE">
                  You earned in {data.month_label}
                </T>
                <T size={38} weight="700" color={C.white} style={{ lineHeight: 46 }}>
                  {cash(data.month_earn_cents, data.currency)}
                </T>
                <T size={12} color="#DBEAFE">
                  after Romoa's {data.fee_percent}% fee · from {data.month_bookings} booking{data.month_bookings === 1 ? '' : 's'}
                </T>
              </View>
              <View style={styles.stack}>
                {data.pots.map((p) => (
                  <View key={p.key} style={{ flex: total ? p.cents / total : 1 / 3, backgroundColor: POT[p.key].dot }} />
                ))}
              </View>
              <View style={styles.pots}>
                {data.pots.map((p) => {
                  const on = p.key === pot;
                  return (
                    <PressableScale
                      key={p.key}
                      onPress={() => {
                        haptic.select();
                        setOpen(null);
                        setPot(p.key);
                      }}
                      accessibilityRole="button"
                      accessibilityState={{ selected: on }}
                      outerStyle={{ flex: 1 }}
                      style={[styles.pot, on ? styles.potOn : null]}
                    >
                      <View style={styles.potHead}>
                        <View style={[styles.dot, { backgroundColor: POT[p.key].dot }]} />
                        <T size={11} weight="700" color="#DBEAFE" lines={1}>
                          {POT[p.key].label}
                        </T>
                      </View>
                      <T size={18} weight="700" color={C.white} lines={1}>
                        {cash(p.cents, data.currency)}
                      </T>
                      <T size={11} color="#BFDBFE" lines={2}>
                        {p.key === 'held'
                          ? `${p.count} guest${p.count === 1 ? '' : 's'} not checked in`
                          : p.key === 'ready'
                            ? data.next_payout
                              ? `paid ${day(data.next_payout)}`
                              : 'nothing waiting'
                            : 'this month'}
                      </T>
                    </PressableScale>
                  );
                })}
              </View>
            </FadeIn>

            <View style={styles.card}>
              <T weight="700" style={{ marginBottom: 6 }}>
                How your money moves
              </T>
              {STEPS.map(([title, body], i) => {
                const done = i <= at;
                const now = i === at;
                return (
                  <View key={title} style={{ flexDirection: 'row', gap: 12 }}>
                    <View style={{ alignItems: 'center' }}>
                      <View style={[styles.stepDot, { backgroundColor: now ? C.primary : done ? C.sky : '#F1F5F9' }]}>
                        <T size={13} weight="700" color={now ? C.white : done ? C.primary : C.faint}>
                          {done && !now ? '✓' : i + 1}
                        </T>
                      </View>
                      {i < STEPS.length - 1 ? <View style={[styles.stepLine, { backgroundColor: i < at ? '#BFDBFE' : C.line }]} /> : null}
                    </View>
                    <View style={{ flex: 1, paddingBottom: 10 }}>
                      <T size={14} weight="700">
                        {title}
                      </T>
                      <T size={12} color={C.muted}>
                        {body}
                      </T>
                    </View>
                  </View>
                );
              })}
            </View>

            <View style={{ gap: 2 }}>
              <T size={19} weight="700">
                {POT[pot].title}
              </T>
              <T size={13} color={C.muted}>
                {POT[pot].sub}
              </T>
            </View>
            {rows.length === 0 ? (
              <View style={styles.card}>
                <T size={13} color={C.muted}>
                  Nothing here right now.
                </T>
              </View>
            ) : (
              <View style={[styles.card, { padding: 0, gap: 0, overflow: 'hidden' }]}>
                {rows.map((r) => (
                  <MoneyLine key={`${r.ref}-${r.state}`} r={r} currency={data.currency} fee={data.fee_percent} open={open === r.ref} onPress={() => setOpen(open === r.ref ? null : r.ref)} />
                ))}
              </View>
            )}

            <View style={styles.card}>
              <View style={styles.between}>
                <T weight="700">Where we send your money</T>
                {!editing && data.payout.method ? (
                  <Pressable onPress={() => setEditing(true)} accessibilityRole="button" hitSlop={8}>
                    <T size={13} weight="700" color={C.primary}>
                      Change
                    </T>
                  </Pressable>
                ) : null}
              </View>
              {editing || !data.payout.method ? (
                <View style={{ gap: 10 }}>
                  <View style={styles.methods}>
                    {PAYOUT_WAYS.map((w) => (
                      <PressableScale
                        key={w.key}
                        onPress={() => {
                          setMethod(w.key);
                          setAccount('');
                        }}
                        accessibilityRole="radio"
                        accessibilityState={{ selected: method === w.key }}
                        outerStyle={{ width: '48%', flexGrow: 1 }}
                        style={[styles.method, method === w.key && styles.methodOn]}
                      >
                        <T size={14} weight="700" color={method === w.key ? C.primary : C.ink}>
                          {w.label}
                        </T>
                      </PressableScale>
                    ))}
                  </View>
                  <TextInput
                    value={account}
                    onChangeText={setAccount}
                    placeholder={payoutWay(method).field}
                    accessibilityLabel={payoutWay(method).field}
                    placeholderTextColor={C.slate}
                    keyboardType={payoutWay(method).keyboard}
                    autoCapitalize="none"
                    style={styles.field}
                  />
                  {payoutWay(method).note ? (
                    <T size={12} color={C.faint}>
                      {payoutWay(method).note}
                    </T>
                  ) : null}
                  <PressableScale onPress={savePayout} disabled={!account.trim()} style={[styles.save, !account.trim() && { opacity: 0.5 }]}>
                    <T weight="700" color={C.white}>
                      Save payout details
                    </T>
                  </PressableScale>
                </View>
              ) : (
                <T color={C.muted}>{data.payout.masked}</T>
              )}
            </View>

            <View style={{ flexDirection: 'row', gap: 8 }}>
              <PressableScale onPress={shareStatement} disabled={sharing} outerStyle={{ flex: 1 }} style={styles.btnBlue}>
                <T size={13} weight="700" color={C.white}>
                  {sharing ? 'Getting it…' : `⬇ ${data.month_label} statement`}
                </T>
              </PressableScale>
              <PressableScale onPress={() => router.push('/help' as never)} outerStyle={{ flex: 1 }} style={styles.btnLine}>
                <T size={13} weight="700">
                  A payment looks wrong
                </T>
              </PressableScale>
            </View>
            <T size={12} color={C.faint}>
              Payments go through Romoa's licensed payment partner. Romoa never asks guests to pay you in cash or outside the app.
            </T>
          </>
        )}
      </View>
    </Screen>
  );
}

function MoneyLine({ r, currency, fee, open, onPress }: { r: MoneyRow; currency: string; fee: number; open: boolean; onPress: () => void }) {
  const status = {
    held: { text: r.release_on ? `Held · releases ${day(r.release_on)}` : 'Held', ink: C.amberInk },
    hold: { text: 'On hold · complaint or dispute', ink: C.redDark },
    ready: { text: r.release_on ? `Payday ${day(r.release_on)}` : 'Ready', ink: C.primary },
    paid: { text: r.release_on ? `✓ Paid ${day(r.release_on)}` : '✓ Paid', ink: C.green },
  }[r.state];
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityState={{ expanded: open }} style={styles.line}>
      <View style={styles.between}>
        <View style={{ flex: 1 }}>
          <T size={14} weight="700">
            {r.guest_name}
          </T>
          <T size={12} color={C.muted}>
            {r.what}
          </T>
        </View>
        <View style={{ alignItems: 'flex-end' }}>
          <T size={15} weight="700">
            {cash(r.you_cents, currency)}
          </T>
          <T size={11} weight="700" color={status.ink}>
            {status.text}
          </T>
        </View>
      </View>
      {open ? (
        <View style={styles.breakdown}>
          <View style={styles.between}>
            <T size={13} color={C.muted}>
              Guest paid Romoa
            </T>
            <T size={13} weight="700">
              {cash(r.paid_cents, currency)}
            </T>
          </View>
          <View style={styles.between}>
            <T size={13} color={C.muted}>
              Romoa fee ({fee}%)
            </T>
            <T size={13} weight="700" color={C.redDark}>
              − {cash(r.fee_cents, currency)}
            </T>
          </View>
          <View style={[styles.between, { paddingTop: 6, borderTopWidth: 1, borderTopColor: C.line }]}>
            <T size={13} color={C.muted}>
              You get
            </T>
            <T size={13} weight="700">
              {cash(r.you_cents, currency)}
            </T>
          </View>
          <T size={12} weight="700" color={status.ink}>
            {r.note}
          </T>
        </View>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pad: { paddingHorizontal: 20, gap: 18 },
  hero: { padding: 18, borderRadius: 24, backgroundColor: C.primary, gap: 14 },
  stack: { height: 12, borderRadius: 6, overflow: 'hidden', flexDirection: 'row', backgroundColor: 'rgba(255,255,255,0.15)' },
  pots: { flexDirection: 'row', gap: 8 },
  pot: { padding: 10, borderRadius: 16, borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.2)', backgroundColor: 'rgba(255,255,255,0.06)', gap: 3 },
  potOn: { borderColor: C.white, backgroundColor: 'rgba(255,255,255,0.18)' },
  potHead: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  card: { padding: 16, borderRadius: 22, backgroundColor: C.white, borderWidth: 1, borderColor: C.line, gap: 10 },
  stepDot: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  stepLine: { flex: 1, width: 2, minHeight: 12 },
  between: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
  line: { padding: 14, gap: 10, borderBottomWidth: 1, borderBottomColor: '#F1F5F9' },
  breakdown: { padding: 12, borderRadius: 12, backgroundColor: C.bg, gap: 6 },
  methods: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  method: { height: 44, borderRadius: 12, borderWidth: 1.5, borderColor: C.edge, alignItems: 'center', justifyContent: 'center' },
  methodOn: { borderColor: C.primary, backgroundColor: C.soft },
  field: { height: 48, borderRadius: 12, borderWidth: 1.5, borderColor: C.edge, paddingHorizontal: 12, fontSize: 15, color: C.ink },
  save: { height: 46, borderRadius: 12, backgroundColor: C.primary, alignItems: 'center', justifyContent: 'center' },
  btnBlue: { height: 46, borderRadius: 14, backgroundColor: C.primary, alignItems: 'center', justifyContent: 'center' },
  btnLine: { height: 46, borderRadius: 14, borderWidth: 1.5, borderColor: C.edge, backgroundColor: C.white, alignItems: 'center', justifyContent: 'center' },
});

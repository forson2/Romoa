import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Share, StyleSheet, View } from 'react-native';

import { AdminTop, AdminScreen, Bar, IconTile, O, OButton, OCard, OSeg, Tag, dayLabel, usd } from '../../src/admin';
import { api, errorMessage } from '../../src/api';
import { dialog } from '../../src/dialog';
import type { AdminMoney } from '../../src/types';
import { ErrorState, FadeIn, PressableScale, Skeleton, T, haptic, smooth, useToast } from '../../src/ui';

type Tab = 'places' | 'payouts' | 'fees';

export default function Money() {
  const toast = useToast();
  const [data, setData] = useState<AdminMoney | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>('places');
  const [busy, setBusy] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    try {
      const m = await api.admin.money();
      smooth();
      setData(m);
    } catch (e) {
      setError(errorMessage(e));
    }
  }, []);
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const mark = (ownerIds: string[], label: string, cents: number, local?: string) => {
    const amount = local && !local.startsWith('$') ? `${local} (≈ ${usd(cents)})` : usd(cents);
    if (!data) return;
    const go = async () => {
      setBusy(ownerIds.join());
      try {
        for (const id of ownerIds) await api.admin.markPayout(id, data.payouts.payday, true);
        haptic.success();
        await load();
        toast(`Marked ${amount} as sent`);
      } catch (e) {
        dialog('Could not save', errorMessage(e));
      } finally {
        setBusy(null);
      }
    };
    dialog(
      `Mark ${amount} to ${label} as sent?`,
      data.test_mode
        ? 'Test mode: no money moves. This only records it as paid.'
        : 'Only do this after the money has left through the payment partner. The place sees it as paid.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Mark sent', onPress: go },
      ],
    );
  };

  const undo = async (ownerId: string) => {
    if (!data) return;
    setBusy(ownerId);
    try {
      await api.admin.markPayout(ownerId, data.payouts.payday, false);
      await load();
    } catch (e) {
      dialog('Could not save', errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  const statement = async () => {
    try {
      const csv = await api.admin.statement();
      const month = new Date().toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
      await Share.share({ title: `Romoa statement · ${month}`, message: csv });
    } catch (e) {
      dialog("Couldn't get the statement", errorMessage(e));
    }
  };

  const ready = data ? data.payouts.items.filter((p) => !p.sent && !p.to.startsWith('No')) : [];
  const readyCents = ready.reduce((n, p) => n + p.cents, 0);
  const maxDay = data ? Math.max(1, ...data.upcoming.map((u) => u.cents)) : 1;
  const maxMonth = data ? Math.max(1, ...data.months.map((m) => m.cents)) : 1;

  return (
    <AdminScreen
      refreshing={refreshing}
      onRefresh={async () => {
        setRefreshing(true);
        await load();
        setRefreshing(false);
      }}
    >
      <AdminTop kicker="FINANCE" title="Money" sub="Travellers pay Romoa. Romoa pays places the Friday after check-in. All amounts in USD." />
      {error && !data ? (
        <ErrorState message={error} onRetry={load} />
      ) : !data ? (
        <View style={{ padding: 20, gap: 14 }}>
          <Skeleton style={{ height: 260, borderRadius: 28 }} />
          <Skeleton style={{ height: 200 }} />
        </View>
      ) : (
        <View style={{ padding: 20, gap: 16 }}>
          {data.test_mode ? <Tag label="Test mode · no real money" tone="amber" /> : null}
          <FadeIn style={{ gap: 8 }}>
            <T size={12} weight="600" color="#727985" style={{ letterSpacing: 0.9 }}>
              WHERE THE MONEY IS
            </T>
            <OCard style={{ padding: 16, gap: 12 }}>
              <View style={styles.tri}>
                {[
                  [data.holding_cents - data.payouts.due_cents, '#9AA1AD'],
                  [data.payouts.due_cents, '#A86200'],
                  [data.to_places_cents, O.green],
                ].map(([v, c], k) => (
                  <View key={k} style={{ flex: Math.max(0.02, Number(v)), backgroundColor: String(c) }} />
                ))}
              </View>
              {[
                { l: 'Held', n: 'Paid by travellers, stay not finished yet', v: Math.max(0, data.holding_cents - data.payouts.due_cents), c: '#9AA1AD' },
                { l: 'Ready to pay', n: `Payout run ${new Date(`${data.payouts.payday}T00:00:00`).toLocaleDateString('en-GB', { weekday: 'long' })}`, v: data.payouts.due_cents, c: '#A86200' },
                { l: 'On hold', n: data.on_hold_count ? `${data.on_hold_count} in dispute` : 'Nothing in dispute', v: data.on_hold_cents, c: O.red },
              ].map((r) => (
                <View key={r.l} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <View style={{ width: 8, height: 8, borderRadius: 2, backgroundColor: r.c }} />
                  <View style={{ flex: 1 }}>
                    <T size={14} weight="600">
                      {r.l}
                    </T>
                    <T size={12} color="#727985">
                      {r.n}
                    </T>
                  </View>
                  <T size={15} weight="600" style={{ fontVariant: ['tabular-nums'] }}>
                    {usd(r.v)}
                  </T>
                </View>
              ))}
            </OCard>
          </FadeIn>

          <FadeIn index={1}>
            <OCard style={{ padding: 16, gap: 10 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <T size={13} color="#474D59">
                  Romoa share this month
                </T>
                <View style={styles.feeTag}>
                  <T size={10.5} weight="600" color={O.blue}>
                    FEE {data.fee_percent}%
                  </T>
                </View>
              </View>
              <T size={26} weight="600" style={{ letterSpacing: -0.6 }}>
                {usd(data.fee_cents)}
              </T>
              <View style={styles.months}>
                {data.months.slice(-7).map((m, k, arr) => (
                  <View key={m.label} style={{ flex: 1, alignItems: 'center', gap: 6, justifyContent: 'flex-end' }}>
                    <View style={{ width: '100%', height: Math.max(6, (m.cents / maxMonth) * 80), borderRadius: 4, backgroundColor: k === arr.length - 1 ? O.blue : '#C9CEEF' }} />
                    <T size={10.5} color="#727985">
                      {m.label.slice(0, 1)}
                    </T>
                  </View>
                ))}
              </View>
              <T size={11.5} color="#727985">
                Bars show money paid in by travellers each month.
              </T>
            </OCard>
          </FadeIn>

          <OSeg
            options={[
              { key: 'places', label: 'By place' },
              { key: 'payouts', label: 'Payouts' },
              { key: 'fees', label: "Romoa's share" },
            ]}
            value={tab}
            onChange={setTab}
          />

          {tab === 'places' ? (
            <OCard style={{ paddingHorizontal: 16, paddingVertical: 6 }}>
              {data.places.length === 0 ? (
                <T size={14} color={O.muted} style={{ paddingVertical: 14 }}>
                  Romoa isn't holding money for any place right now.
                </T>
              ) : (
                data.places.map((p, i) => (
                  <View key={p.business_id} style={[styles.row, i ? styles.line : null]}>
                    <View style={{ flex: 1, gap: 2 }}>
                      <T size={14} weight="700" lines={1}>
                        {p.name}
                      </T>
                      <T size={12} color={O.muted}>
                        {p.bookings} {p.bookings === 1 ? 'booking' : 'bookings'} · {usd(p.held_cents)} held · {usd(p.fee_cents)} fee
                      </T>
                      <T size={12} weight="600" color={p.flag === 'ok' ? O.muted : O.red}>
                        {p.when}
                      </T>
                    </View>
                    <View style={{ alignItems: 'flex-end' }}>
                      <T size={11} color={O.muted}>
                        gets
                      </T>
                      <T size={16} weight="700">
                        {usd(p.gets_cents)}
                      </T>
                    </View>
                  </View>
                ))
              )}
            </OCard>
          ) : null}

          {tab === 'payouts' ? (
            <>
              <OCard style={{ padding: 16, gap: 4 }}>
                <View style={{ flexDirection: 'row', alignItems: 'baseline', marginBottom: 6 }}>
                  <T size={16} weight="700" style={{ flex: 1 }}>
                    This Friday · {dayLabel(data.payouts.payday)}
                  </T>
                  <T size={13} weight="700" color={O.green}>
                    {data.payouts.items.length === 0 ? 'Nothing due' : data.payouts.due_cents ? `${usd(data.payouts.due_cents)} to send` : '✓ All sent'}
                  </T>
                </View>
                {data.payouts.items.map((p) => {
                  const missing = p.to.startsWith('No');
                  return (
                    <View key={p.owner_id} style={[styles.row, styles.line]}>
                      <View style={{ flex: 1 }}>
                        <T size={14} weight="700" lines={1}>
                          {p.name}
                        </T>
                        <T size={12} color={missing ? O.red : O.muted}>
                          {p.to}
                        </T>
                      </View>
                      <View style={{ alignItems: 'flex-end' }}>
                        <T size={14} weight="700">
                          {p.local || usd(p.cents)}
                        </T>
                        {p.local && !p.local.startsWith('$') ? (
                          <T size={11} color={O.muted}>
                            ≈ {usd(p.cents)}
                          </T>
                        ) : null}
                      </View>
                      <PressableScale
                        disabled={missing || busy != null}
                        onPress={() => (p.sent ? undo(p.owner_id) : mark([p.owner_id], p.name, p.cents, p.local))}
                        accessibilityRole="button"
                        accessibilityLabel={p.sent ? `Sent to ${p.name}. Tap to undo` : `Mark payout to ${p.name} as sent`}
                        style={[styles.send, { backgroundColor: missing ? O.redBg : p.sent ? O.greenBg : O.blue }]}
                      >
                        <T size={12} weight="700" color={missing ? O.red : p.sent ? O.green : O.white}>
                          {missing ? 'No details' : p.sent ? 'Sent' : 'Send'}
                        </T>
                      </PressableScale>
                    </View>
                  );
                })}
                {ready.length > 1 ? (
                  <View style={{ marginTop: 10 }}>
                    <OButton
                      label={`Send all ready · ${usd(readyCents)}`}
                      onPress={() => mark(ready.map((p) => p.owner_id), `${ready.length} places`, readyCents)}
                      busy={busy != null}
                    />
                  </View>
                ) : null}
                <T size={12} color={O.muted} style={{ marginTop: 8 }}>
                  {data.payouts.test_mode
                    ? 'Test mode: no money moves. “Send” only records it.'
                    : 'Send the money through the payment partner first, then mark it here.'}
                </T>
              </OCard>
              <OCard style={{ padding: 16, gap: 10 }}>
                <T size={16} weight="700">
                  Coming Fridays
                </T>
                {data.upcoming.map((u) => (
                  <View key={u.payday} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                    <T size={13} style={{ width: 92 }}>
                      {dayLabel(u.payday)}
                    </T>
                    <Bar pct={(u.cents / maxDay) * 100} />
                    <T size={13} weight="700" style={{ width: 70, textAlign: 'right' }}>
                      {usd(u.cents)}
                    </T>
                  </View>
                ))}
                {data.upcoming.length === 0 ? (
                  <T size={13} color={O.muted}>
                    Nothing to pay on the coming Fridays yet.
                  </T>
                ) : null}
              </OCard>
            </>
          ) : null}

          {tab === 'fees' ? (
            <OCard style={{ padding: 16, gap: 12 }}>
              <View style={{ flexDirection: 'row', alignItems: 'baseline' }}>
                <T size={16} weight="700" style={{ flex: 1 }}>
                  Romoa's share
                </T>
                <T size={12} color={O.muted}>
                  last 7 months
                </T>
              </View>
              <View style={styles.bars} accessibilityLabel={data.months.map((m) => `${m.label} ${usd(m.cents)}`).join(', ')}>
                {data.months.map((m, i) => (
                  <View key={m.label} style={{ flex: 1, alignItems: 'center', gap: 6 }}>
                    <T size={10} weight="700" color={O.muted}>
                      {m.cents ? usd(m.cents) : ''}
                    </T>
                    <View
                      style={{
                        width: '62%',
                        height: Math.max(6, Math.round((m.cents / maxMonth) * 110)),
                        borderRadius: 8,
                        backgroundColor: i === data.months.length - 1 ? O.blue : '#A9C8FA',
                      }}
                    />
                    <T size={11} color={O.muted}>
                      {m.label}
                    </T>
                  </View>
                ))}
              </View>
            </OCard>
          ) : null}

          <PressableScale onPress={statement} accessibilityRole="button" scaleTo={0.98}>
            <OCard style={{ padding: 16, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <IconTile icon="document-text" tone="green" />
              <View style={{ flex: 1 }}>
                <T size={15} weight="700">
                  {new Date().toLocaleDateString('en-GB', { month: 'long' })} statement
                </T>
                <T size={12} color={O.muted}>
                  Every booking, fee, refund and payout as a spreadsheet
                </T>
              </View>
              <T size={14} weight="700" color={O.blue}>
                Share
              </T>
            </OCard>
          </PressableScale>
        </View>
      )}
    </AdminScreen>
  );
}

const styles = StyleSheet.create({
  tri: { flexDirection: 'row', height: 8, borderRadius: 4, overflow: 'hidden', gap: 2 },
  feeTag: { height: 20, paddingHorizontal: 7, borderRadius: 4, backgroundColor: O.blueBg, justifyContent: 'center' },
  months: { flexDirection: 'row', gap: 8, height: 110, alignItems: 'flex-end' },
  hold: { borderRadius: 28, backgroundColor: O.blue, padding: 20, gap: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12 },
  line: { borderTopWidth: 1, borderTopColor: O.line },
  send: { minHeight: 34, paddingHorizontal: 14, borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
  bars: { flexDirection: 'row', alignItems: 'flex-end', height: 150 },
});

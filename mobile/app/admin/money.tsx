import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Share, StyleSheet, View } from 'react-native';

import { AdminBack, AdminScreen, Bar, IconTile, O, OButton, OCard, OSeg, Tag, blueShadow, dayLabel, usd } from '../../src/admin';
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
  const total = data ? Math.max(1, data.holding_cents) : 1;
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
      <AdminBack
        title="Money"
        sub="Every dollar Romoa holds, and where it goes"
        onBack={() => router.navigate('/admin' as never)}
        right={data?.test_mode ? <Tag label="Test mode · no real money" tone="amber" /> : undefined}
      />
      {error && !data ? (
        <ErrorState message={error} onRetry={load} />
      ) : !data ? (
        <View style={{ padding: 20, gap: 14 }}>
          <Skeleton style={{ height: 260, borderRadius: 28 }} />
          <Skeleton style={{ height: 200 }} />
        </View>
      ) : (
        <View style={{ padding: 20, gap: 16 }}>
          <FadeIn>
            <View style={[styles.hold, blueShadow]}>
              <T size={12} weight="700" color="rgba(255,255,255,0.85)" style={{ letterSpacing: 0.4 }}>
                ROMOA IS HOLDING
              </T>
              <T size={38} weight="700" color={O.white} style={{ fontWeight: '800', letterSpacing: -1, lineHeight: 44 }}>
                {usd(data.holding_cents)}
              </T>
              <T size={13} color="rgba(255,255,255,0.85)">
                For {data.holding_count} paid {data.holding_count === 1 ? 'booking' : 'bookings'}. Places are paid the Friday after check-in.
              </T>
            </View>
          </FadeIn>

          <FadeIn index={1}>
            <OCard style={{ padding: 18, gap: 14 }}>
              {[
                { l: 'To places, after check-in', n: `${data.holding_count - data.on_hold_count} bookings`, v: data.to_places_cents, c: O.blue },
                { l: "Romoa's fee", n: `${data.fee_percent}% of each booking`, v: data.fee_cents, c: O.green },
                { l: 'On hold', n: data.on_hold_count ? `${data.on_hold_count} in dispute` : 'Nothing in dispute', v: data.on_hold_cents, c: O.red },
              ].map((r) => (
                <View key={r.l} style={{ gap: 6 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'baseline' }}>
                    <View style={{ flex: 1 }}>
                      <T size={14} weight="700">
                        {r.l}
                      </T>
                      <T size={12} color={O.muted}>
                        {r.n}
                      </T>
                    </View>
                    <T size={17} weight="700" style={{ fontWeight: '800' }}>
                      {usd(r.v)}
                    </T>
                  </View>
                  <Bar pct={(r.v / total) * 100} color={r.c} />
                </View>
              ))}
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
                          {missing ? 'No details' : p.sent ? '✓ Sent' : 'Send'}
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
  hold: { borderRadius: 28, backgroundColor: O.blue, padding: 20, gap: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12 },
  line: { borderTopWidth: 1, borderTopColor: O.line },
  send: { minHeight: 34, paddingHorizontal: 14, borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
  bars: { flexDirection: 'row', alignItems: 'flex-end', height: 150 },
});

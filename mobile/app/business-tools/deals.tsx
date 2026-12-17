import { LinearGradient } from 'expo-linear-gradient';
import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { api, errorMessage } from '../../src/api';
import { ListingPicker, StepRow, Switch, ToolHeader, box, useListing } from '../../src/toolsKit';
import { cash } from '../../src/business';
import type { Deal, DealKind, StayDetail } from '../../src/types';
import { Button, C, ErrorState, FadeIn, Screen, Skeleton, T, haptic, useToast } from '../../src/ui';

const INFO: Record<DealKind, { icon: string; tile: string; title: string; desc: string; rule: string; unit: (n: number) => string; step: number; min: number; max: number }> = {
  long_stay: { icon: '🌙', tile: '#EEF2FF', title: 'Long stay', desc: 'For guests who stay longer', rule: 'From', unit: (n) => `${n} nights`, step: 1, min: 2, max: 60 },
  early_bird: { icon: '🐦', tile: '#ECFDF5', title: 'Early bird', desc: 'For guests who book well ahead', rule: 'Booked at least', unit: (n) => `${n} days`, step: 15, min: 15, max: 180 },
  last_minute: { icon: '⏰', tile: C.amberSoft, title: 'Last minute', desc: 'Fill empty nights that are close', rule: 'Within', unit: (n) => `${n} days`, step: 1, min: 1, max: 30 },
};

const label = (d: Deal) =>
  d.kind === 'long_stay' ? `−${d.pct}% for ${d.rule}+ nights` : d.kind === 'early_bird' ? `Early bird −${d.pct}%` : `Last minute −${d.pct}%`;

export default function BizDeals() {
  const toast = useToast();
  const { listings, id, setId, error: listError } = useListing();
  const [deals, setDeals] = useState<Deal[] | null>(null);
  const [stay, setStay] = useState<StayDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    if (!id) return;
    setError(null);
    try {
      const [d, s] = await Promise.all([api.biz.deals(id), api.biz.listing(id)]);
      setDeals(d);
      setStay(s);
      setDirty(false);
    } catch (e) {
      setError(errorMessage(e));
    }
  }, [id]);
  useEffect(() => {
    load();
  }, [load]);

  const change = (kind: DealKind, patch: Partial<Deal>) => {
    setDeals((all) => (all ? all.map((d) => (d.kind === kind ? { ...d, ...patch } : d)) : all));
    setDirty(true);
  };
  const save = async () => {
    if (!id || !deals) return;
    setSaving(true);
    try {
      setDeals(await api.biz.saveDeals(id, deals.map(({ kind, is_on, pct, rule }) => ({ kind, is_on, pct, rule }))));
      setDirty(false);
      haptic.success();
      toast('Deals saved. Travellers see them now.');
    } catch (e) {
      toast(errorMessage(e), 'error');
    } finally {
      setSaving(false);
    }
  };

  const base = stay?.rooms.filter((r) => r.is_active !== false).reduce((m, r) => Math.min(m, r.price_cents), Infinity) ?? 0;
  const best = Math.max(0, ...(deals ?? []).filter((d) => d.is_on).map((d) => d.pct));
  const on = (deals ?? []).filter((d) => d.is_on);
  const cur = stay?.currency ?? 'USD';
  const err = listError || error;

  return (
    <Screen bottomSpace={60}>
      <View style={styles.pad}>
        <ToolHeader title="Deals" sub="Discounts travellers see on your stay. Turn them on and pick how much." />
        <ListingPicker listings={listings} id={id} onPick={setId} />
        {err ? (
          <ErrorState message={err} onRetry={load} />
        ) : !deals || !stay ? (
          <Skeleton style={{ height: 380 }} />
        ) : (
          <>
            <FadeIn style={box}>
              <T size={12} weight="700" color={C.faint} style={{ letterSpacing: 0.6 }}>
                WHAT TRAVELLERS SEE
              </T>
              <View style={styles.preview}>
                <LinearGradient colors={['#7DD3FC', '#0EA5E9', '#0369A1']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ height: 90 }} />
                <View style={{ padding: 12, gap: 8 }}>
                  <View style={styles.between}>
                    <T weight="700" lines={1} style={{ flex: 1 }}>
                      {stay.name}
                    </T>
                    {Number.isFinite(base) && base > 0 ? (
                      <T size={13} color={C.muted}>
                        {best ? (
                          <T size={13} color={C.slate} style={{ textDecorationLine: 'line-through' }}>
                            {cash(base, cur)}{' '}
                          </T>
                        ) : null}
                        <T size={16} weight="700">
                          {cash(Math.round(base * (1 - best / 100)), cur)}
                        </T>{' '}
                        a night
                      </T>
                    ) : null}
                  </View>
                  <View style={styles.wrap}>
                    {on.length ? (
                      on.map((d) => (
                        <View key={d.kind} style={styles.tag}>
                          <T size={12} weight="700" color="#14532D">
                            {label(d)}
                          </T>
                        </View>
                      ))
                    ) : (
                      <T size={12} color={C.faint}>
                        No deals on. Turn one on below.
                      </T>
                    )}
                  </View>
                </View>
              </View>
            </FadeIn>

            {deals.map((d, i) => {
              const info = INFO[d.kind];
              return (
                <FadeIn key={d.kind} index={i + 1} style={box}>
                  <View style={styles.row}>
                    <View style={[styles.tile, { backgroundColor: info.tile }]}>
                      <T size={22}>{info.icon}</T>
                    </View>
                    <View style={{ flex: 1 }}>
                      <T weight="700">{info.title}</T>
                      <T size={13} color={C.muted}>
                        {info.desc}
                        {d.used ? ` · used ${d.used}× this month` : ''}
                      </T>
                    </View>
                    <Switch on={d.is_on} onChange={(v) => change(d.kind, { is_on: v })} label={`${info.title} deal`} />
                  </View>
                  {d.is_on ? (
                    <>
                      <StepRow
                        label="Discount"
                        value={`${d.pct}%`}
                        valueColor={C.green}
                        onDown={() => change(d.kind, { pct: Math.max(5, d.pct - 5) })}
                        onUp={() => change(d.kind, { pct: Math.min(50, d.pct + 5) })}
                      />
                      <StepRow
                        label={info.rule}
                        value={info.unit(d.rule)}
                        width={80}
                        onDown={() => change(d.kind, { rule: Math.max(info.min, d.rule - info.step) })}
                        onUp={() => change(d.kind, { rule: Math.min(info.max, d.rule + info.step) })}
                      />
                      {d.kind === 'long_stay' && base > 0 && Number.isFinite(base) ? (
                        <View style={styles.example}>
                          <T size={12} color={C.muted}>
                            A {d.rule}-night stay at {cash(base, cur)} costs {cash(Math.round(base * d.rule * (1 - d.pct / 100)), cur)} instead of{' '}
                            {cash(base * d.rule, cur)}.
                          </T>
                        </View>
                      ) : null}
                    </>
                  ) : null}
                </FadeIn>
              );
            })}

            <View style={{ gap: 4 }}>
              {[
                "Deals don't add up: a guest gets the one biggest discount they qualify for.",
                "Deals come off the room price, not extras. Romoa's fee is worked out on the price after the deal.",
                'Bookings already made keep the price they were booked at.',
              ].map((x) => (
                <T key={x} size={12} color={C.faint}>
                  • {x}
                </T>
              ))}
            </View>
            <Button title={dirty ? 'Save deals' : 'Saved'} onPress={save} loading={saving} disabled={!dirty} />
          </>
        )}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  pad: { paddingHorizontal: 20, gap: 16 },
  preview: { borderRadius: 18, overflow: 'hidden', borderWidth: 1, borderColor: C.line },
  between: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 8 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  tag: { paddingHorizontal: 9, paddingVertical: 5, borderRadius: 9, backgroundColor: C.greenSoft },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  tile: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  example: { padding: 10, borderRadius: 12, backgroundColor: C.bg },
});

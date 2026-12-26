import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { api, errorMessage } from '../../src/api';
import { NEED_LABEL } from '../../src/business';
import { H as C } from '../../src/host';
import { AMBER, BackRow, GrowBar, HButton, HCard, HSwitch, INK3, Label, Line, StepLine, hostPad } from '../../src/hostKit';
import { HostTabs } from '../../src/HostTabs';
import { ListingPicker, useListing } from '../../src/toolsKit';
import type { Dashboard, Deal, DealKind } from '../../src/types';
import { ErrorState, FadeIn, PressableScale, Screen, Skeleton, T, haptic, smooth, useToast } from '../../src/ui';

const RULE: Record<DealKind, { title: string; unit: (n: number) => string; step: number; min: number; max: number }> = {
  long_stay: { title: 'Nights to stay', unit: (n) => `${n}`, step: 1, min: 2, max: 60 },
  early_bird: { title: 'Days ahead', unit: (n) => `${n}`, step: 15, min: 15, max: 180 },
  last_minute: { title: 'Days before arrival', unit: (n) => `${n}`, step: 1, min: 1, max: 30 },
};
const NAME: Record<DealKind, (d: Deal) => string> = {
  long_stay: (d) => `Stay ${d.rule} nights · ${d.pct}% off`,
  early_bird: (d) => `Book ${d.rule} days ahead · ${d.pct}% off`,
  last_minute: (d) => `Last ${d.rule === 1 ? 'day' : `${d.rule} days`} · ${d.pct}% off`,
};
const ABOUT: Record<DealKind, string> = {
  long_stay: 'For guests who stay longer',
  early_bird: 'For guests who book early',
  last_minute: 'Fills empty nights that are close',
};

export default function BizDeals() {
  const toast = useToast();
  const { listings, id, setId, error: listError, reload } = useListing();
  const [deals, setDeals] = useState<Deal[] | null>(null);
  const [asked, setAsked] = useState<Dashboard | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<DealKind | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const load = useCallback(async () => {
    if (!id) return;
    setError(null);
    try {
      const [d, dash] = await Promise.all([api.biz.deals(id), api.biz.dashboard().catch(() => null)]);
      setDeals(d);
      setAsked(dash);
    } catch (e) {
      setError(errorMessage(e));
    }
  }, [id]);
  useEffect(() => {
    load();
  }, [load]);

  const send = async (next: Deal[], say?: string) => {
    if (!id) return;
    try {
      setDeals(await api.biz.saveDeals(id, next.map(({ kind, is_on, pct, rule }) => ({ kind, is_on, pct, rule }))));
      if (say) toast(say);
    } catch (e) {
      toast(errorMessage(e), 'error');
      load();
    }
  };
  // Every change saves by itself: switches at once, − and + shortly after the last tap.
  const change = (kind: DealKind, patch: Partial<Deal>) => {
    if (!deals) return;
    const next = deals.map((d) => (d.kind === kind ? { ...d, ...patch } : d));
    setDeals(next);
    if (timer.current) clearTimeout(timer.current);
    if ('is_on' in patch) send(next, patch.is_on ? 'Deal is on. Travellers see it now.' : 'Deal paused');
    else timer.current = setTimeout(() => send(next), 700);
  };

  const needs = [...(asked?.fit_needs ?? []).map((n) => ({ ...n, have: true })), ...(asked?.tip_need ? [{ ...asked.tip_need, have: false }] : [])].sort((a, b) => b.travellers - a.travellers);
  const top = needs[0]?.travellers || 1;
  const tip = asked?.tip_need;
  const off = deals?.find((d) => !d.is_on && d.kind !== open);
  const err = listError || error;

  return (
    <View style={{ flex: 1, backgroundColor: C.page }}>
      <Screen background={C.page} bottomSpace={110}>
        <View style={hostPad}>
          <FadeIn>
            <BackRow title="Deals" home="/business/menu" />
          </FadeIn>
          <FadeIn index={1} style={{ gap: 4 }}>
            <T size={26} weight="700" style={{ letterSpacing: -0.6, lineHeight: 31 }}>
              Deals
            </T>
            <T size={14} color={C.body} style={{ lineHeight: 20 }}>
              Fill quiet nights with the right offer. Numbers live in{' '}
              <T size={14} weight="600" color={C.primary}>
                Analytics
              </T>
              .
            </T>
          </FadeIn>
          <ListingPicker listings={listings} id={id} onPick={setId} />

          {err ? (
            <ErrorState message={err} onRetry={() => (listError ? reload() : load())} />
          ) : !deals ? (
            <Skeleton style={{ height: 380, borderRadius: 14 }} />
          ) : (
            <>
              {needs.length ? (
                <FadeIn index={2} style={{ gap: 6 }}>
                  <Label>What travellers ask for</Label>
                  <HCard style={{ paddingVertical: 8 }}>
                    {needs.map((n, i) => (
                      <View key={n.need} style={styles.askRow}>
                        <T size={13.5} weight={n.have ? '500' : '600'} color={n.have ? C.ink : AMBER} lines={1} style={{ width: 138 }}>
                          {NEED_LABEL[n.need]}
                        </T>
                        <GrowBar share={n.travellers / top} color={n.have ? C.primary : AMBER} delay={300 + i * 50} />
                        <T size={13} weight="700" style={{ width: 40, textAlign: 'right' }}>
                          {n.travellers.toLocaleString('en')}
                        </T>
                      </View>
                    ))}
                  </HCard>
                  {tip ? (
                    <View style={styles.tip}>
                      <T size={13.5} color="#6B3A08" style={{ flex: 1, lineHeight: 19 }}>
                        <T size={13.5} weight="700" color="#6B3A08">
                          {tip.travellers.toLocaleString('en')} {tip.travellers === 1 ? 'traveller needs' : 'travellers need'} this: {NEED_LABEL[tip.need].toLowerCase()}.
                        </T>{' '}
                        If one of your rooms has it, add it there.
                      </T>
                      <HButton small title="Add" onPress={() => router.push('/business/listings')} />
                    </View>
                  ) : null}
                </FadeIn>
              ) : null}

              <FadeIn index={3} style={{ gap: 8 }}>
                <Label>Deals</Label>
                <HCard>
                  {deals.map((d, i) => {
                    const r = RULE[d.kind];
                    const opened = open === d.kind;
                    return (
                      <View key={d.kind}>
                        <Line last={i === deals.length - 1 && !opened} style={{ paddingVertical: 13 }}>
                          <PressableScale
                            haptic="select"
                            scaleTo={0.99}
                            onPress={() => {
                              smooth();
                              setOpen(opened ? null : d.kind);
                            }}
                            accessibilityRole="button"
                            accessibilityLabel={`${NAME[d.kind](d)}. Change it`}
                            outerStyle={{ flex: 1 }}
                            style={{ gap: 2 }}
                          >
                            <T size={15} weight="600">
                              {NAME[d.kind](d)}
                            </T>
                            <T size={12.5} color={INK3}>
                              {!d.is_on ? `Paused · ${ABOUT[d.kind].toLowerCase()}` : d.used ? `Used by ${d.used} ${d.used === 1 ? 'guest' : 'guests'} this month` : ABOUT[d.kind]}
                            </T>
                          </PressableScale>
                          <HSwitch on={d.is_on} onChange={(v) => change(d.kind, { is_on: v })} label={NAME[d.kind](d)} />
                        </Line>
                        {opened ? (
                          <View style={{ paddingLeft: 12 }}>
                            <StepLine title="Discount" value={`${d.pct}%`} down={d.pct > 5 ? () => change(d.kind, { pct: d.pct - 5 }) : undefined} up={d.pct < 50 ? () => change(d.kind, { pct: d.pct + 5 }) : undefined} />
                            <StepLine
                              title={r.title}
                              value={r.unit(d.rule)}
                              last={i === deals.length - 1}
                              down={d.rule > r.min ? () => change(d.kind, { rule: Math.max(r.min, d.rule - r.step) }) : undefined}
                              up={d.rule < r.max ? () => change(d.kind, { rule: Math.min(r.max, d.rule + r.step) }) : undefined}
                            />
                          </View>
                        ) : null}
                      </View>
                    );
                  })}
                </HCard>
                {off ? (
                  <HButton
                    title="Make a new deal"
                    kind="plain"
                    icon="add"
                    onPress={() => {
                      haptic.select();
                      smooth();
                      setOpen(off.kind);
                      change(off.kind, { is_on: true });
                    }}
                  />
                ) : null}
                <T size={12.5} color={INK3} style={{ lineHeight: 18 }}>
                  A guest gets the one biggest discount they qualify for. Extras and bookings already made keep their price.
                </T>
              </FadeIn>

              <FadeIn index={4}>
                <PressableScale onPress={() => router.push('/business-tools/updates')} scaleTo={0.985} accessibilityRole="button" style={styles.tell}>
                  <View style={styles.tile}>
                    <Ionicons name="megaphone-outline" size={18} color={C.primary} />
                  </View>
                  <View style={{ flex: 1, gap: 2 }}>
                    <T size={15} weight="600">
                      Tell travellers about a deal
                    </T>
                    <T size={12.5} color={INK3}>
                      Post it as an update on your stay page
                    </T>
                  </View>
                  <Ionicons name="chevron-forward" size={17} color={INK3} />
                </PressableScale>
              </FadeIn>
            </>
          )}
        </View>
      </Screen>
      <HostTabs active="menu" />
    </View>
  );
}

const styles = StyleSheet.create({
  askRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8 },
  tip: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 12, borderRadius: 12, backgroundColor: C.amberSoft },
  tell: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 14, borderRadius: 14, backgroundColor: C.white, borderWidth: 1, borderColor: C.line },
  tile: { width: 38, height: 38, borderRadius: 10, backgroundColor: C.soft, alignItems: 'center', justifyContent: 'center' },
});

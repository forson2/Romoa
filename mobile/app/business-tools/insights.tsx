import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { api, errorMessage } from '../../src/api';
import { ListingPicker, ToolHeader, box, useListing } from '../../src/toolsKit';
import { HostMoneyCard } from '../../src/HostMoneyCard';
import type { Insights, ViewSource } from '../../src/types';
import { ErrorState, FadeIn, type IconName, PressableScale, Screen, Segmented, Skeleton, T } from '../../src/ui';
import { H as C } from '../../src/host';

const SOURCE: Record<ViewSource, { label: string; color: string }> = {
  search: { label: 'Search', color: C.primary },
  explore: { label: 'Explore', color: '#60A5FA' },
  map: { label: 'Map', color: '#93C5FD' },
  fit: { label: 'Fit For Me', color: '#F59E0B' },
  other: { label: 'Links & other', color: '#CBD5E1' },
};
const VERDICT = {
  better: { label: 'Better', bg: C.greenSoft, ink: '#14532D' },
  value: { label: 'Good value', bg: C.greenSoft, ink: '#14532D' },
  same: { label: 'About the same', bg: '#F1F5F9', ink: C.muted },
  behind: { label: 'Behind', bg: C.amberSoft, ink: C.amberInk },
};
const TIP_ICON = (key: string): IconName => (key === 'photos' ? 'camera-outline' : key === 'deal' ? 'pricetag-outline' : 'checkmark-circle-outline');
const pct = (a: number, b: number) => (b ? `${((a / b) * 100).toFixed(a / b < 0.1 ? 1 : 0)}%` : '–');

export default function BizInsights() {
  return <InsightsView />;
}

/** Views and bookings. As the Analytics tab it has no back button and links to money and the calendar. */
export function InsightsView({ tab = false }: { tab?: boolean }) {
  const { listings, id, setId, error: listError } = useListing();
  const [period, setPeriod] = useState<'this' | 'last'>('this');
  const [data, setData] = useState<Insights | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!id) return;
    setError(null);
    try {
      setData(await api.biz.insights(id, period));
    } catch (e) {
      setError(errorMessage(e));
    }
  }, [id, period]);
  useEffect(() => {
    load();
  }, [load]);

  const err = listError || error;
  const f = data?.funnel;
  const maxDay = Math.max(1, ...(data?.days ?? []).map((d) => d.opened));

  return (
    <Screen bottomSpace={60}>
      <View style={styles.pad}>
        <ToolHeader
          back={!tab}
          title={tab ? 'Analytics' : 'Views & bookings'}
          sub={tab ? `${new Date().toLocaleDateString('en-GB', { month: 'long' })} · 1–${new Date().getDate()} so far` : 'How travellers find you, and how you compare with places near you.'}
        />
        {tab ? <HostMoneyCard /> : null}
        <ListingPicker listings={listings} id={id} onPick={setId} />
        <Segmented
          options={[
            { key: 'this', label: 'This month' },
            { key: 'last', label: 'Last month' },
          ]}
          value={period}
          onChange={setPeriod}
        />
        {err ? (
          <ErrorState message={err} onRetry={load} />
        ) : !data || !f ? (
          <Skeleton style={{ height: 420 }} />
        ) : (
          <>
            <FadeIn style={styles.hero}>
              <T size={13} weight="700" color="#9BA3B0">
                {data.label}
                {data.change_pct != null ? ` · ${data.change_pct >= 0 ? 'up' : 'down'} ${Math.abs(data.change_pct)}% on the month before` : ''}
              </T>
              <T size={22} weight="700" color={C.white} style={{ lineHeight: 28 }}>
                {f.booked} booking{f.booked === 1 ? '' : 's'} from {f.opened} visit{f.opened === 1 ? '' : 's'} to your page
              </T>
              {[
                ['Saw you in a list', f.seen, '', f.seen],
                ['Opened your page', f.opened, pct(f.opened, f.seen), f.opened],
                ['Saved you', f.saved, pct(f.saved, f.opened), f.saved],
                ['Booked', f.booked, `${pct(f.booked, f.opened)} of visits`, f.booked],
              ].map(([label, v, rate, w], i) => (
                <View key={label as string} style={{ gap: 5 }}>
                  <View style={styles.between}>
                    <T size={13} color="#C7CCD4">
                      {label as string}
                    </T>
                    <T size={13} color="#C7CCD4">
                      <T size={15} weight="700" color={C.white}>
                        {v as number}
                      </T>
                      {rate ? ` · ${rate}` : ''}
                    </T>
                  </View>
                  <View style={styles.track}>
                    <View
                      style={{
                        height: '100%',
                        borderRadius: 5,
                        width: `${f.seen ? Math.max(3, Math.round(((w as number) / f.seen) * 100)) : 0}%`,
                        backgroundColor: i === 3 ? '#FDE68A' : '#93C5FD',
                      }}
                    />
                  </View>
                </View>
              ))}
            </FadeIn>

            <View style={box}>
              <View style={styles.between}>
                <T weight="700">Page visits each day</T>
                <T size={12} color={C.faint}>
                  last 14 days
                </T>
              </View>
              <View style={styles.bars}>
                {data.days.map((d) => (
                  <View
                    key={d.day}
                    accessibilityLabel={`${d.day}: ${d.opened} visits`}
                    style={{ flex: 1, height: Math.max(3, Math.round((d.opened / maxDay) * 80)), borderTopLeftRadius: 4, borderTopRightRadius: 4, backgroundColor: d.opened === maxDay && d.opened > 0 ? C.primary : '#BFDBFE' }}
                  />
                ))}
              </View>
            </View>

            <View style={box}>
              <T weight="700">Where they found you</T>
              {data.sources.length === 0 ? (
                <T size={13} color={C.muted}>
                  No visits yet this month. Travellers find you once you're live and in their search.
                </T>
              ) : (
                <>
                  <View style={styles.stack}>
                    {data.sources.map((s) => (
                      <View key={s.source} style={{ width: `${s.pct}%`, backgroundColor: SOURCE[s.source].color }} />
                    ))}
                  </View>
                  <View style={styles.legend}>
                    {data.sources.map((s) => (
                      <View key={s.source} style={styles.legendItem}>
                        <View style={{ width: 10, height: 10, borderRadius: 3, backgroundColor: SOURCE[s.source].color }} />
                        <T size={13} color={C.muted}>
                          {SOURCE[s.source].label}{' '}
                          <T size={13} weight="700">
                            {s.pct}%
                          </T>
                        </T>
                      </View>
                    ))}
                  </View>
                </>
              )}
            </View>

            <View style={{ gap: 2 }}>
              <T size={19} weight="700">
                Compare with nearby
              </T>
              <T size={13} color={C.muted}>
                {data.area ? `${data.area} · ` : ''}
                {data.peers} similar place{data.peers === 1 ? '' : 's'}
              </T>
            </View>
            {data.compare.length === 0 ? (
              <View style={box}>
                <T size={13} color={C.muted}>
                  There aren't enough similar places near you to compare yet. This fills in as more places join Romoa.
                </T>
              </View>
            ) : (
              <View style={[box, { padding: 0, gap: 0, overflow: 'hidden' }]}>
                {data.compare.map((c) => (
                  <View key={c.key} style={styles.cmp}>
                    <View style={styles.between}>
                      <T size={14} weight="700">
                        {c.label}
                      </T>
                      <View style={[styles.pill, { backgroundColor: VERDICT[c.verdict].bg }]}>
                        <T size={11} weight="700" color={VERDICT[c.verdict].ink}>
                          {VERDICT[c.verdict].label}
                        </T>
                      </View>
                    </View>
                    <View style={styles.scale}>
                      <View style={[styles.areaMark, { left: `${c.area_pos}%` }]} />
                      <View style={[styles.youMark, { left: `${c.you_pos}%` }]} />
                    </View>
                    <View style={styles.between}>
                      <T size={12} color={C.muted}>
                        You{' '}
                        <T size={12} weight="700" color={C.primary}>
                          {c.you}
                        </T>
                      </T>
                      <T size={12} color={C.muted}>
                        Area average{' '}
                        <T size={12} weight="700">
                          {c.area}
                        </T>
                      </T>
                    </View>
                  </View>
                ))}
              </View>
            )}
            <T size={12} color={C.faint}>
              Nearby numbers are averages. Romoa never shows you another business's name, bookings or earnings, and never shows yours to them.
            </T>

            {data.tips.length ? (
              <>
                <T size={19} weight="700">
                  Get more bookings
                </T>
                {data.tips.map((t) => (
                  <PressableScale
                    key={t.key}
                    onPress={() => router.push(t.key === 'deal' ? '/business-tools/deals' : '/business/listings')}
                    accessibilityRole="link"
                    style={[box, styles.tip]}
                  >
                    <View style={styles.tipIcon}>
                      <Ionicons name={TIP_ICON(t.key)} size={18} color={C.primary} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <T size={14} weight="700">
                        {t.title}
                      </T>
                      <T size={12} color={C.muted}>
                        {t.why}
                      </T>
                    </View>
                    <T size={18} color={C.primary}>
                      ›
                    </T>
                  </PressableScale>
                ))}
              </>
            ) : null}
          </>
        )}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  links: { flexDirection: 'row', gap: 10 },
  link: { padding: 14, borderRadius: 14, backgroundColor: C.white, borderWidth: 1, borderColor: C.line, gap: 6 },
  pad: { paddingHorizontal: 20, gap: 16 },
  hero: { padding: 18, borderRadius: 16, backgroundColor: C.ink, gap: 12 },
  between: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  track: { height: 10, borderRadius: 5, backgroundColor: 'rgba(255,255,255,0.15)', overflow: 'hidden' },
  bars: { height: 84, flexDirection: 'row', alignItems: 'flex-end', gap: 4, borderBottomWidth: 1, borderBottomColor: C.line },
  stack: { height: 14, borderRadius: 7, overflow: 'hidden', flexDirection: 'row' },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6, width: '46%' },
  cmp: { padding: 14, gap: 8, borderBottomWidth: 1, borderBottomColor: '#F1F5F9' },
  pill: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8 },
  scale: { height: 8, borderRadius: 4, backgroundColor: '#F1F5F9', marginVertical: 6 },
  areaMark: { position: 'absolute', top: -4, width: 3, height: 16, borderRadius: 2, backgroundColor: C.slate, marginLeft: -1 },
  youMark: { position: 'absolute', top: -5, width: 18, height: 18, marginLeft: -9, borderRadius: 9, backgroundColor: C.primary, borderWidth: 3, borderColor: C.white },
  tip: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  tipIcon: { width: 40, height: 40, borderRadius: 12, backgroundColor: C.soft, alignItems: 'center', justifyContent: 'center' },
});

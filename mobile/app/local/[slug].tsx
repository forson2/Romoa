import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, TextInput, View } from 'react-native';

import { api, errorMessage } from '../../src/api';
import { fetchOrCached } from '../../src/cache';
import { NEAR_KM, km, kmLabel, useHere } from '../../src/here';
import { Tag, ago } from '../../src/kit';
import { PlanSheet } from '../../src/plan';
import { type PrayerTime, nextPrayer, prayerTimes } from '../../src/prayer';
import type { LocalInfo } from '../../src/types';
import { BackTitle, Button, C, Card, Chip, ErrorState, FadeIn, PressableScale, Segmented, Skeleton, Screen, T, haptic, smooth, useToast } from '../../src/ui';
import { useAsync } from '../../src/useAsync';

type Tab = 'prices' | 'essentials' | 'customs' | 'hours';

// A plain line icon for customs cards, from their tag.
const TAG_ICON: Record<string, keyof typeof Ionicons.glyphMap> = {
  Dress: 'shirt-outline', Greeting: 'hand-left-outline', Tips: 'cash-outline', Money: 'cash-outline', Photos: 'camera-outline',
  Scams: 'warning-outline', Safety: 'shield-checkmark-outline', Time: 'time-outline', Wildlife: 'paw-outline',
  Food: 'restaurant-outline', Meals: 'restaurant-outline', Eating: 'restaurant-outline', Dining: 'restaurant-outline',
  Coffee: 'cafe-outline', Tea: 'cafe-outline', Wine: 'wine-outline', Alcohol: 'wine-outline', Rules: 'document-text-outline',
  Sacred: 'flower-outline', Offerings: 'flower-outline', Mosques: 'moon-outline', Weekend: 'calendar-outline',
  Trails: 'walk-outline', Clean: 'leaf-outline', Plastic: 'leaf-outline', Reef: 'water-outline', Pools: 'water-outline',
  Vapes: 'ban-outline', Drones: 'ban-outline', Fire: 'flame-outline', History: 'library-outline', Hospitality: 'home-outline',
};

/** Minutes since midnight right now, in the place's own time zone. */
function placeNow(utcOffset: number): number {
  const d = new Date();
  return (d.getUTCHours() * 60 + d.getUTCMinutes() + Math.round(utcOffset * 60) + 1440) % 1440;
}

export default function LocalTips() {
  const params = useLocalSearchParams<{ slug: string }>();
  const toast = useToast();
  const [slug, setSlug] = useState(params.slug);
  const [tab, setTab] = useState<Tab>('prices');
  const [info, setInfo] = useState<{ data: LocalInfo; at: number; offline: boolean } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [report, setReport] = useState(false);
  const places = useAsync(() => api.destinations(), []);
  // Follow the traveller: switch to the nearest destination, unless they pick one themselves.
  const { here, status: hereStatus, retry: findMe } = useHere();
  const [chosen, setChosen] = useState(false);
  const byDistance = useMemo(() => {
    const list = places.data ?? [];
    if (!here) return list.map((p) => ({ p, dist: null as number | null }));
    return list.map((p) => ({ p, dist: km(here, p) })).sort((a, b) => (a.dist as number) - (b.dist as number));
  }, [places.data, here]);
  const nearest = here ? byDistance[0] : undefined;
  useEffect(() => {
    if (chosen || !places.data?.length) return;
    if (nearest && nearest.dist != null && (nearest.dist <= NEAR_KM || slug === 'near')) {
      if (nearest.p.slug !== slug) setSlug(nearest.p.slug);
    } else if (slug === 'near' && hereStatus !== 'finding') setSlug(places.data[0].slug);
  }, [nearest, chosen, places.data, slug, hereStatus]);

  const load = useCallback(async () => {
    setError(null);
    try {
      if (slug === 'near') return; // waiting for the location
      const r = await fetchOrCached(`local-${slug}`, () => api.local(slug));
      smooth();
      setInfo(r);
    } catch (e) {
      setError(errorMessage(e));
    }
  }, [slug]);

  useEffect(() => {
    setInfo(null);
    load();
  }, [load]);

  const prayers = useMemo(() => (info ? prayerTimes(info.data.lat, info.data.lng, info.data.utc_offset) : []), [info]);
  const next = info ? nextPrayer(prayers, placeNow(info.data.utc_offset)) : undefined;
  const d = info?.data;
  // Most destinations have tips but few listed prices: open on Essentials then.
  useEffect(() => {
    if (d && tab === 'prices' && !d.prices.length && d.essentials.length) setTab('essentials');
  }, [d]); // eslint-disable-line react-hooks/exhaustive-deps
  const usd = (n: number) => (d ? `≈ $${(n * d.usd_rate).toFixed(n * d.usd_rate < 10 ? 2 : 0)}` : '');

  return (
    <View style={{ flex: 1, backgroundColor: C.page }}>
      <Screen
        background={C.page}
        bottomSpace={40}
        refreshing={refreshing}
        onRefresh={async () => {
          setRefreshing(true);
          await load();
          setRefreshing(false);
        }}
      >
        <View style={styles.pad}>
          <FadeIn style={{ gap: 14 }}>
            <BackTitle
              title="Local tips"
              onBack={() => (router.canGoBack() ? router.back() : router.replace('/'))}
              sub={`${d ? d.name : 'What things cost and how things work'}${info?.offline ? ` · offline copy from ${ago(new Date(info.at).toISOString())}` : ''}`}
            />
          </FadeIn>

          {hereStatus === 'finding' && !here ? (
            <View style={styles.here}>
              <Ionicons name="locate" size={16} color={C.primary} />
              <T size={13} color={C.primary} style={{ flex: 1 }}>
                Finding tips for where you are…
              </T>
            </View>
          ) : nearest && nearest.dist != null ? (
            <PressableScale
              onPress={() => {
                smooth();
                setChosen(false);
                setSlug(nearest.p.slug);
              }}
              accessibilityRole="button"
              style={styles.here}
            >
              <Ionicons name="location" size={16} color={C.primary} />
              <T size={13} color={C.primary} weight="600" style={{ flex: 1 }}>
                {nearest.dist <= NEAR_KM ? `You're near ${nearest.p.name}` : `Nearest Romoa place: ${nearest.p.name} · ${kmLabel(nearest.dist)}`}
              </T>
              {slug !== nearest.p.slug ? (
                <T size={12} weight="700" color={C.primary}>
                  Show
                </T>
              ) : null}
            </PressableScale>
          ) : hereStatus === 'off' || hereStatus === 'failed' ? (
            <PressableScale onPress={findMe} accessibilityRole="button" style={styles.here}>
              <Ionicons name="location-outline" size={16} color={C.muted} />
              <T size={13} color={C.muted} style={{ flex: 1 }}>
                Turn on location to see tips for where you are
              </T>
              <T size={12} weight="700" color={C.primary}>
                Try again
              </T>
            </PressableScale>
          ) : null}

          {byDistance.length ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.bleed} contentContainerStyle={styles.chips}>
              {byDistance.map(({ p, dist }, i) => (
                <Chip
                  key={p.slug}
                  label={dist != null && i < 3 ? `${p.name} · ${kmLabel(dist)}` : p.name}
                  on={p.slug === slug}
                  tone="blue"
                  onPress={() => {
                    setChosen(true);
                    setSlug(p.slug);
                  }}
                />
              ))}
            </ScrollView>
          ) : null}

          <Segmented<Tab>
            value={tab}
            onChange={(t) => {
              smooth();
              setTab(t);
            }}
            options={[
              { key: 'prices', label: 'Prices' },
              { key: 'essentials', label: 'Essentials' },
              { key: 'customs', label: 'Customs' },
              { key: 'hours', label: 'Hours' },
            ]}
          />

          {error && !d ? (
            <ErrorState message={error} onRetry={load} />
          ) : !d ? (
            <View style={{ gap: 12 }}>
              <Skeleton style={{ height: 160 }} />
              <Skeleton style={{ height: 120 }} />
            </View>
          ) : tab === 'prices' ? (
            <View style={{ gap: 14 }}>
              <View style={styles.note}>
                <Ionicons name="information-circle" size={18} color={C.amberInk} />
                <T size={13} color={C.amberInk} style={{ flex: 1 }}>
                  Usual prices in {d.currency}, so you know when something is too high. Always agree taxi fares before you leave.
                </T>
              </View>
              {d.prices.map((g, gi) => (
                <FadeIn key={g.title} index={gi}>
                  <Card style={{ paddingVertical: 6 }}>
                    <T size={16} weight="700" style={styles.groupTitle}>
                      {g.icon} {g.title}
                    </T>
                    {g.rows.map((r, i) => (
                      <View key={r.item} style={[styles.priceRow, i > 0 && styles.divider]}>
                        <View style={{ flex: 1, gap: 2 }}>
                          <T weight="600">{r.item}</T>
                          {r.note ? (
                            <T size={13} color={C.faint}>
                              {r.note}
                            </T>
                          ) : null}
                        </View>
                        <View style={{ alignItems: 'flex-end' }}>
                          <T weight="700">
                            {r.low.toLocaleString()}–{r.high.toLocaleString()}
                          </T>
                          <T size={12} color={C.faint}>
                            {usd(r.low)}–{usd(r.high).replace('≈ ', '')}
                          </T>
                        </View>
                      </View>
                    ))}
                  </Card>
                </FadeIn>
              ))}
              {d.recent_reports.length ? (
                <Card style={{ paddingVertical: 6 }}>
                  <T size={16} weight="700" style={styles.groupTitle}>
                    🧾 Recently paid by travellers
                  </T>
                  {d.recent_reports.map((r, i) => (
                    <View key={`${r.item}-${i}`} style={[styles.priceRow, i > 0 && styles.divider]}>
                      <View style={{ flex: 1 }}>
                        <T weight="600">{r.item}</T>
                        <T size={12} color={C.faint}>
                          {ago(r.created_at)}
                          {r.note ? ` · ${r.note}` : ''}
                        </T>
                      </View>
                      <T weight="700">
                        {r.currency} {r.amount.toLocaleString()}
                      </T>
                    </View>
                  ))}
                </Card>
              ) : null}
              <Button title="Tell others what you paid" icon="add-circle-outline" kind="ghost" onPress={() => setReport(true)} />
            </View>
          ) : tab === 'essentials' || tab === 'customs' ? (
            <View style={{ gap: 12 }}>
              {tab === 'customs' && next ? <PrayerCard next={next} /> : null}
              {d[tab].length === 0 ? (
                <Card style={{ padding: 16 }}>
                  <T color={C.muted}>No {tab} tips for {d.name} yet. Check Key facts on the destination page.</T>
                </Card>
              ) : null}
              {d[tab].map((c, i) => (
                <FadeIn key={`${i}-${c.title}`} index={Math.min(i, 8)}>
                  <Card style={styles.tip}>
                    <View style={styles.tipIcon}>
                      <Ionicons name={TAG_ICON[c.tag] ?? 'bulb-outline'} size={19} color={C.primary} />
                    </View>
                    <View style={{ flex: 1, gap: 4 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                        <T weight="700">{c.title}</T>
                        {c.tag ? <Tag label={c.tag} /> : null}
                      </View>
                      <T size={14} color={C.body}>
                        {c.body}
                      </T>
                    </View>
                  </Card>
                </FadeIn>
              ))}
            </View>
          ) : (
            <View style={{ gap: 14 }}>
              <Card style={{ padding: 16, gap: 10 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <T size={16} weight="700">
                    🕌 Prayer times today
                  </T>
                  {next ? <Tag label={`Next: ${next.name} ${next.time}`} bg={C.greenSoft} ink={C.green} /> : null}
                </View>
                <View style={styles.prayers}>
                  {prayers.map((p) => (
                    <View key={p.name} style={[styles.prayer, next?.name === p.name && styles.prayerOn]}>
                      <T size={12} weight="600" color={next?.name === p.name ? C.white : C.faint}>
                        {p.name}
                      </T>
                      <T weight="700" color={next?.name === p.name ? C.white : C.ink}>
                        {p.time}
                      </T>
                    </View>
                  ))}
                </View>
                <T size={12} color={C.faint}>
                  Worked out on your phone for {d.name}, so it works offline. Mosques may differ by a few minutes.
                </T>
              </Card>
              <Card style={{ paddingVertical: 6 }}>
                <T size={16} weight="700" style={styles.groupTitle}>
                  🕘 Opening hours
                </T>
                {d.hours.map((h, i) => (
                  <View key={h.what} style={[styles.priceRow, i > 0 && styles.divider]}>
                    <T weight="600" style={{ flex: 1 }}>
                      {h.what}
                    </T>
                    <T color={C.body} style={{ textAlign: 'right', flexShrink: 1 }}>
                      {h.when}
                    </T>
                  </View>
                ))}
              </Card>
            </View>
          )}
        </View>
      </Screen>

      {d ? (
        <ReportSheet
          visible={report}
          currency={d.currency}
          onClose={() => setReport(false)}
          onSend={async (item, amount, note) => {
            try {
              await api.reportPrice(d.slug, { item, amount, currency: d.currency, note });
              haptic.success();
              setReport(false);
              toast('Thanks! Other travellers will see this');
              load();
            } catch (e) {
              toast(errorMessage(e), 'error');
            }
          }}
        />
      ) : null}
    </View>
  );
}

function PrayerCard({ next }: { next: PrayerTime }) {
  return (
    <View style={[styles.note, { backgroundColor: C.greenSoft }]}>
      <T size={18}>🕌</T>
      <T size={13} color={C.green} style={{ flex: 1 }}>
        Next prayer: <T size={13} weight="700" color={C.green}>{next.name} at {next.time}</T>. See all times under Hours.
      </T>
    </View>
  );
}

function ReportSheet({
  visible,
  currency,
  onClose,
  onSend,
}: {
  visible: boolean;
  currency: string;
  onClose: () => void;
  onSend: (item: string, amount: number, note: string) => Promise<void>;
}) {
  const [item, setItem] = useState('');
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (visible) {
      setItem('');
      setAmount('');
      setNote('');
    }
  }, [visible]);
  const value = Number(amount.replace(/,/g, ''));
  const ok = item.trim().length >= 2 && value > 0;
  return (
    <PlanSheet visible={visible} onClose={onClose}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ gap: 12 }}>
        <T size={20} weight="700">
          What did you pay?
        </T>
        <TextInput value={item} onChangeText={setItem} placeholder="e.g. Tuk-tuk to Fort Jesus" placeholderTextColor={C.slate} style={styles.field} maxLength={80} />
        <View style={[styles.field, { flexDirection: 'row', alignItems: 'center', gap: 8 }]}>
          <T weight="700" color={C.muted}>
            {currency}
          </T>
          <TextInput value={amount} onChangeText={(v) => setAmount(v.replace(/[^\d.,]/g, ''))} keyboardType="decimal-pad" placeholder="0" placeholderTextColor={C.slate} style={{ flex: 1, fontSize: 16, color: C.ink }} />
        </View>
        <TextInput value={note} onChangeText={setNote} placeholder="Note (optional), e.g. after bargaining" placeholderTextColor={C.slate} style={styles.field} maxLength={120} />
        <Button
          title="Share price"
          loading={busy}
          disabled={!ok}
          onPress={async () => {
            setBusy(true);
            await onSend(item.trim(), value, note.trim());
            setBusy(false);
          }}
        />
      </KeyboardAvoidingView>
    </PlanSheet>
  );
}

const styles = StyleSheet.create({
  here: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 10, borderRadius: 14, backgroundColor: C.soft, minHeight: 44 },
  pad: { paddingHorizontal: 20, gap: 16 },
  bleed: { marginHorizontal: -20 },
  chips: { paddingHorizontal: 20, gap: 8 },
  note: { flexDirection: 'row', gap: 8, alignItems: 'center', backgroundColor: C.amberSoft, borderRadius: 14, padding: 12 },
  groupTitle: { paddingHorizontal: 16, paddingTop: 10, paddingBottom: 6 },
  priceRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 11 },
  divider: { borderTopWidth: 1, borderTopColor: C.line },
  tipIcon: { width: 42, height: 42, borderRadius: 14, backgroundColor: '#EEF4FF', alignItems: 'center', justifyContent: 'center' },
  tip: { flexDirection: 'row', gap: 14, padding: 16, alignItems: 'flex-start' },
  prayers: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  prayer: { width: '31%', flexGrow: 1, borderRadius: 14, backgroundColor: C.bg, paddingVertical: 10, alignItems: 'center', gap: 2 },
  prayerOn: { backgroundColor: C.green },
  field: { backgroundColor: C.white, borderRadius: 14, borderWidth: 1, borderColor: C.line, paddingHorizontal: 14, height: 50, fontSize: 16, color: C.ink },
});

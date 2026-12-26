import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Modal, Pressable, RefreshControl, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { api } from '../../src/api';
import { useAuth } from '../../src/auth';
import { useRates } from '../../src/currency';
import { type Fit, fitFor } from '../../src/fit';
import { INTEREST } from '../../src/kit';
import { type NeedOption, TOP_NEEDS, needMet, needOption, useMyNeeds } from '../../src/needs';
import { PREF_GROUPS } from '../../src/tags';
import type { DestinationCard, Interest } from '../../src/types';
import { C, ErrorState, FadeIn, PressableScale, Skeleton, T, smooth } from '../../src/ui';
import { NeedChip, PlaceCard } from '../../src/PlaceCard';
import { useAsync } from '../../src/useAsync';

const MOODS: Interest[] = ['beach', 'nature', 'culture', 'spa', 'adventure'];
const MOOD_NAME: Record<string, string> = { beach: 'Beaches', nature: 'Nature', culture: 'Culture', spa: 'Spa & calm', adventure: 'Adventure', night: 'Nightlife' };

export default function Explore() {
  const { user } = useAuth();
  const insets = useSafeAreaInsets();
  const places = useAsync(() => api.destinations(), [user?.id, user?.needs.join(',')]);
  const [query, setQuery] = useState('');
  // Your needs: saved on the phone, shared with the destination page's "Is it right for you?".
  const [picks, setPicks] = useMyNeeds(user?.needs ?? []);
  const pickOpts = useMemo(() => picks.map(needOption).filter((o): o is NeedOption => !!o), [picks]);
  const [needSheet, setNeedSheet] = useState(false);
  const [tab, setTab] = useState<0 | 1>(0);

  const all = places.data ?? [];
  const metCount = (d: DestinationCard) => pickOpts.filter((o) => needMet(d, o)).length;
  const rates = useRates();
  const fits = useMemo(() => {
    const who = { interests: user?.interests ?? [], needs: [], budget: user?.budget ?? null, picks: pickOpts };
    return new Map(all.map((d) => [d.slug, fitFor(d, who, null, rates?.usd_per ?? null)]));
  }, [all, pickOpts, rates, user?.interests, user?.budget]);
  const fitOf = (d: DestinationCard) => fits.get(d.slug) as Fit;
  // Best for you: highest fit first. Trending: the server's order, places that meet more of your needs first.
  const shown = useMemo(
    () =>
      tab === 0
        ? [...all].sort((a, b) => fitOf(b).score - fitOf(a).score)
        : all.map((d, i) => ({ d, i, n: metCount(d) })).sort((a, b) => b.n - a.n || a.i - b.i).map((x) => x.d),
    [all, pickOpts, tab, fits], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const matching = useMemo(() => all.filter((d) => metCount(d) === pickOpts.length).length, [all, pickOpts]); // eslint-disable-line react-hooks/exhaustive-deps
  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return all.filter((d) => `${d.name} ${d.country} ${d.city} ${d.tagline}`.toLowerCase().includes(q)).slice(0, 6);
  }, [query, all]);

  const moodSub = (k: Interest) => {
    const names = all.filter((d) => d.interests.includes(k)).map((d) => d.name);
    return names.length ? names.slice(0, 2).join(', ') : INTEREST[k].sub;
  };
  const toggle = (key: string) => {
    smooth();
    setPicks(picks.includes(key) ? picks.filter((x) => x !== key) : [...picks, key]);
  };
  // Needs picked from "More needs" that aren't in the top row come first.
  const extraPicks = pickOpts.filter((o) => !TOP_NEEDS.some((t) => t.key === o.key));

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: C.page }}
      contentContainerStyle={{ paddingTop: insets.top + 16, paddingBottom: insets.bottom + 130, gap: 24 }}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      refreshControl={<RefreshControl refreshing={places.refreshing} tintColor={C.primary} onRefresh={() => places.reload(true)} />}
    >
      <FadeIn style={{ paddingHorizontal: 24, gap: 14 }}>
        <View>
          <T size={30} weight="800" style={{ letterSpacing: -0.9, lineHeight: 36 }}>
            Explore
          </T>
          <T size={14} color={C.muted}>
            By mood, and by what you need
          </T>
        </View>
        <View style={styles.search}>
          <Ionicons name="search" size={20} color={C.muted} />
          <TextInput
            value={query}
            onChangeText={(t) => {
              smooth(180);
              setQuery(t);
            }}
            placeholder="A city, a stay, a thing to do"
            placeholderTextColor={C.faint}
            accessibilityLabel="Search places"
            returnKeyType="search"
            onSubmitEditing={() => matches[0] && router.push(`/destination/${matches[0].slug}`)}
            style={styles.searchInput}
          />
          {query ? (
            <PressableScale onPress={() => setQuery('')} accessibilityLabel="Clear search" style={styles.clear}>
              <Ionicons name="close" size={14} color={C.muted} />
            </PressableScale>
          ) : null}
        </View>
        {matches.length ? (
          <View style={styles.results}>
            {matches.map((d, i) => (
              <PressableScale
                key={d.slug}
                onPress={() => router.push(`/destination/${d.slug}`)}
                style={[styles.resultRow, i < matches.length - 1 ? styles.resultLine : null]}
              >
                <Ionicons name="location-outline" size={18} color={C.primary} />
                <T size={15} weight="600" style={{ flex: 1 }}>
                  {d.name}
                  <T size={14} color={C.muted}>
                    {' '}
                    · {d.country}
                  </T>
                </T>
                <Ionicons name="chevron-forward" size={16} color={C.slate} />
              </PressableScale>
            ))}
          </View>
        ) : query.trim() && !places.loading ? (
          <T size={14} color={C.muted}>
            No destination called “{query.trim()}” yet.
          </T>
        ) : null}
      </FadeIn>

      <FadeIn index={1} style={{ paddingHorizontal: 24 }}>
        <PressableScale onPress={() => router.push('/find')} accessibilityRole="button" accessibilityLabel="Find my place: four quick questions" style={styles.find}>
          <View style={{ flex: 1, gap: 4 }}>
            <T size={12} weight="700" color="#7A4B00" style={{ letterSpacing: 1.4 }}>
              FIND MY PLACE
            </T>
            <T size={16} weight="700">
              Not sure where to go?
            </T>
            <T size={13} color={C.body}>
              Four quick questions, then your best places.
            </T>
          </View>
          <View style={styles.findGo}>
            <Ionicons name="arrow-forward" size={20} color={C.white} />
          </View>
        </PressableScale>
      </FadeIn>

      <View style={{ gap: 12 }}>
        <FadeIn index={2} style={[styles.between, { paddingHorizontal: 24 }]}>
          <T size={22} weight="700" style={{ letterSpacing: -0.4 }}>
            Moods
          </T>
        </FadeIn>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingHorizontal: 24, paddingBottom: 4 }}>
          {MOODS.map((k, i) => (
            <FadeIn key={k} index={3 + i}>
              <PressableScale onPress={() => router.push(`/mood/${k}`)} accessibilityRole="button" accessibilityLabel={MOOD_NAME[k]} style={styles.mood}>
                <View style={styles.moodIcon}>
                  <Ionicons name={INTEREST[k].icon} size={21} color={C.primary} />
                </View>
                <View style={{ gap: 2 }}>
                  <T size={15} weight="700">
                    {MOOD_NAME[k]}
                  </T>
                  <T size={12} color={C.muted} lines={1}>
                    {moodSub(k)}
                  </T>
                </View>
              </PressableScale>
            </FadeIn>
          ))}
        </ScrollView>
      </View>

      <View style={{ paddingHorizontal: 24, gap: 14 }}>
        <FadeIn index={4}>
          <T size={22} weight="700" style={{ letterSpacing: -0.4 }}>
            Destinations
          </T>
          <T size={13} color={C.muted}>
            {places.loading ? 'Loading…' : `${all.length} ${all.length === 1 ? 'place' : 'places'}${pickOpts.length ? ` · ${matching} with all your needs` : ''}`}
          </T>
        </FadeIn>
        <FadeIn index={5} style={styles.tabs}>
          {(['Best for you', 'Trending'] as const).map((l, i) => {
            const on = tab === i;
            return (
              <PressableScale
                key={l}
                outerStyle={{ flex: 1 }}
                onPress={() => {
                  smooth();
                  setTab(i as 0 | 1);
                }}
                accessibilityRole="tab"
                accessibilityState={{ selected: on }}
                style={[styles.tab, { borderBottomColor: on ? C.ink : 'transparent' }]}
              >
                <T size={15} weight="700" color={on ? C.ink : C.muted}>
                  {l}
                </T>
              </PressableScale>
            );
          })}
        </FadeIn>
        <FadeIn index={6} style={{ gap: 8 }}>
          <T size={11} weight="700" color={C.muted} style={{ letterSpacing: 1.2 }}>
            YOUR NEEDS
          </T>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -24 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 24 }}>
            <PressableScale onPress={() => setNeedSheet(true)} accessibilityRole="button" style={styles.moreNeeds}>
              <T size={13} weight="600" color="#475569">
                + More needs
              </T>
            </PressableScale>
            {[...extraPicks, ...TOP_NEEDS].map((n) => (
              <NeedChip key={n.key} label={n.label} on={picks.includes(n.key)} onPress={() => toggle(n.key)} />
            ))}
          </ScrollView>
        </FadeIn>
        <T size={13} color={C.muted}>
          {tab === 0 ? 'Sorted by how well each place fits you' : 'Most booked by Romoa travellers this week'}
        </T>
        {places.loading ? (
          <>
            <Skeleton style={{ height: 270, borderRadius: 20 }} />
            <Skeleton style={{ height: 270, borderRadius: 20 }} />
          </>
        ) : places.error ? (
          <ErrorState message={places.error.message} onRetry={() => places.reload()} />
        ) : shown.length ? (
          shown.map((d, i) => (
            <FadeIn key={d.slug} index={Math.min(i, 5)}>
              <PlaceCard d={d} i={all.indexOf(d)} fit={fitOf(d)} needs={pickOpts} />
            </FadeIn>
          ))
        ) : (
          <FadeIn style={styles.none}>
            <Ionicons name="compass-outline" size={22} color={C.amberInk} />
            <View style={{ flex: 1 }}>
              <T size={15} weight="700">
                No destinations yet
              </T>
              <T size={13} color={C.muted}>
                Romoa is adding destinations now. Pull down to check again.
              </T>
            </View>
          </FadeIn>
        )}
      </View>

      <Modal visible={needSheet} animationType="slide" transparent onRequestClose={() => setNeedSheet(false)}>
        <Pressable style={styles.scrim} onPress={() => setNeedSheet(false)} accessibilityLabel="Close" />
        <View style={[styles.sheet, { paddingBottom: insets.bottom + 12 }]}>
          <View style={styles.grab} />
          <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20 }}>
            <T size={20} weight="700" style={{ flex: 1 }}>
              Your needs
            </T>
            {picks.length ? (
              <PressableScale onPress={() => { smooth(); setPicks([]); }} accessibilityRole="button" style={{ minHeight: 36, justifyContent: 'center', paddingHorizontal: 6 }}>
                <T size={14} weight="700" color={C.primary}>
                  Clear
                </T>
              </PressableScale>
            ) : null}
          </View>
          <T size={13} color={C.muted} style={{ paddingHorizontal: 20, marginTop: -4 }}>
            Pick everything you need. Places that have more of them come first, and your fit score uses them too.
          </T>
          <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingVertical: 12, gap: 18 }} showsVerticalScrollIndicator={false}>
            <View style={{ gap: 8 }}>
              <T size={11} weight="700" color={C.muted} style={{ letterSpacing: 1.2 }}>
                MOST CHOSEN
              </T>
              <View style={styles.wrap}>
                {TOP_NEEDS.map((n) => (
                  <NeedChip key={n.key} label={n.label} on={picks.includes(n.key)} onPress={() => toggle(n.key)} />
                ))}
              </View>
            </View>
            {PREF_GROUPS.map((grp) => {
              const items = grp.items.filter((it) => !TOP_NEEDS.some((t) => t.key === it.key || t.tag === it.key));
              if (!items.length) return null;
              return (
                <View key={grp.key} style={{ gap: 8 }}>
                  <T size={11} weight="700" color={C.muted} style={{ letterSpacing: 1.2 }}>
                    {grp.label.toUpperCase()}
                  </T>
                  <View style={styles.wrap}>
                    {items.map((it) => (
                      <NeedChip key={it.key} label={it.label} on={picks.includes(it.key)} onPress={() => toggle(it.key)} />
                    ))}
                  </View>
                </View>
              );
            })}
          </ScrollView>
          <View style={{ paddingHorizontal: 20 }}>
            <PressableScale onPress={() => setNeedSheet(false)} accessibilityRole="button" style={styles.showBtn}>
              <T size={16} weight="700" color={C.white}>
                {picks.length ? `Show places · ${picks.length} ${picks.length === 1 ? 'need' : 'needs'}` : 'Done'}
              </T>
            </PressableScale>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scrim: { flex: 1, backgroundColor: 'rgba(15,23,42,0.35)' },
  sheet: { maxHeight: '88%', backgroundColor: C.white, borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingTop: 8, gap: 8 },
  grab: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3, backgroundColor: C.line },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  showBtn: { minHeight: 52, borderRadius: 16, backgroundColor: C.ink, alignItems: 'center', justifyContent: 'center' },
  between: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
  search: { height: 54, borderRadius: 18, backgroundColor: C.white, borderWidth: 1.5, borderColor: C.line, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, gap: 10 },
  searchInput: { flex: 1, fontSize: 16, color: C.ink, paddingVertical: 0 },
  clear: { width: 26, height: 26, borderRadius: 13, backgroundColor: '#F1F5F9', alignItems: 'center', justifyContent: 'center' },
  results: { backgroundColor: C.white, borderRadius: 18, borderWidth: 1, borderColor: C.line, overflow: 'hidden' },
  resultRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, minHeight: 50 },
  resultLine: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line },
  find: { borderRadius: 16, padding: 16, backgroundColor: '#FFF4CC', borderWidth: 1, borderColor: '#FFD966', flexDirection: 'row', alignItems: 'center', gap: 14 },
  findGo: { width: 44, height: 44, borderRadius: 22, backgroundColor: C.ink, alignItems: 'center', justifyContent: 'center' },
  mood: { width: 118, padding: 14, borderRadius: 16, backgroundColor: C.white, borderWidth: 1, borderColor: C.line, gap: 10 },
  moodIcon: { width: 38, height: 38, borderRadius: 12, backgroundColor: '#EEF4FF', alignItems: 'center', justifyContent: 'center' },
  tabs: { flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: C.line },
  tab: { height: 44, alignItems: 'center', justifyContent: 'center', borderBottomWidth: 2.5, marginBottom: -1 },
  chip: { height: 36, paddingHorizontal: 12, borderRadius: 18, borderWidth: 1.5, borderColor: C.line, backgroundColor: C.white, flexDirection: 'row', alignItems: 'center', gap: 6 },
  chipOn: { backgroundColor: C.ink, borderColor: C.ink },
  moreNeeds: { height: 36, paddingHorizontal: 12, borderRadius: 18, borderWidth: 1, borderStyle: 'dashed', borderColor: '#94A3B8', alignItems: 'center', justifyContent: 'center' },
  card: { borderRadius: 20, backgroundColor: C.white, borderWidth: 1, borderColor: C.line, overflow: 'hidden' },
  photo: { height: 170, overflow: 'hidden' },
  fitPill: { position: 'absolute', top: 12, left: 12, height: 28, paddingHorizontal: 10, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.95)', justifyContent: 'center' },
  saveBtn: { position: 'absolute', top: 10, right: 10, width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.95)', alignItems: 'center', justifyContent: 'center' },
  cardBody: { paddingHorizontal: 16, paddingTop: 14, paddingBottom: 16, gap: 6 },
  why: { flexDirection: 'row', alignItems: 'flex-start', gap: 6 },
  none: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, borderRadius: 20, backgroundColor: C.amberSoft },
});

import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from '../../src/Gradient';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Image, Keyboard, ScrollView, StyleSheet, TextInput, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle } from 'react-native-svg';

const ACircle = Animated.createAnimatedComponent(Circle);

import { AlertBanner, ComingSoon } from '../../src/ComingSoon';
import { api, errorMessage, mediaUrl } from '../../src/api';
import { useAuth } from '../../src/auth';
import { useApprox, useRates } from '../../src/currency';
import { BUDGET_WORD, MONTHS, MONTHS_LONG, type MonthKind, dayUsd, fitFor, monthKind } from '../../src/fit';
import { type NeedOption, needMet, needOption, useMyNeeds } from '../../src/needs';
import { KIND, money, needInfo } from '../../src/format';
import { INTEREST, SPOT, SectionHead, TRAVELLER, ago, gradientFor, serviceMeta, shadowSoft } from '../../src/kit';
import type { BusinessKind, Comment, DayCost, DestinationDetail, DestPhoto, ServiceCard, TravellerType, User } from '../../src/types';
import { C, Chip, ErrorState, FadeIn, Loading, PressableScale, RoundButton, T, haptic, smooth, useToast } from '../../src/ui';
import { useAsync } from '../../src/useAsync';

const HERO = 330;
const FILTERS: { key: TravellerType; label: string }[] = [
  { key: '', label: 'All' },
  { key: 'family', label: 'Families' },
  { key: 'halal', label: 'Halal' },
  { key: 'solo', label: 'Solo women' },
  { key: 'access', label: 'Step-free' },
];

/** The destination's photos: swipe through them. Each shows who took it, as open licences ask. */
function HeroPhotos({ photos, name }: { photos: DestPhoto[]; name: string }) {
  const { width } = useWindowDimensions();
  const [at, setAt] = useState(0);
  const p = photos[Math.min(at, photos.length - 1)];
  const line = [p?.caption, p?.credit ? `Photo: ${p.credit.replace(/^Photo:\s*/i, '')}` : ''].filter(Boolean).join(' · ');
  return (
    <View style={StyleSheet.absoluteFill}>
      <ScrollView
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={(e) => setAt(Math.round(e.nativeEvent.contentOffset.x / Math.max(1, width)))}
        accessibilityLabel={`Photos of ${name}, ${photos.length} in all`}
      >
        {photos.map((x) => (
          <Image
            key={x.id}
            source={{ uri: mediaUrl(x.url) }}
            style={{ width, height: '100%' }}
            resizeMode="cover"
            accessibilityLabel={x.caption || `${name}`}
            accessibilityIgnoresInvertColors
          />
        ))}
      </ScrollView>
      <LinearGradient pointerEvents="none" colors={['rgba(2,6,23,0.35)', 'transparent', 'transparent', 'rgba(2,6,23,0.45)']} style={StyleSheet.absoluteFill} />
      <View pointerEvents="none" style={styles.heroFoot}>
        {line ? (
          <T size={10} color="rgba(255,255,255,0.9)" lines={1} style={{ flex: 1 }}>
            {line}
          </T>
        ) : (
          <View style={{ flex: 1 }} />
        )}
        {photos.length > 1 ? (
          <View style={{ flexDirection: 'row', gap: 4 }}>
            {photos.slice(0, 8).map((x, i) => (
              <View key={x.id} style={[styles.heroDot, i === at ? styles.heroDotOn : null]} />
            ))}
          </View>
        ) : null}
      </View>
    </View>
  );
}

// ---------- is it right for you? ----------
function RightForYou({ d, user }: { d: DestinationDetail; user: User }) {
  const rates = useRates();
  const month = new Date().getMonth() + 1;
  const [picks] = useMyNeeds(user.needs);
  const pickOpts = picks.map(needOption).filter((o): o is NeedOption => !!o);
  const kind = monthKind(d, month);
  const great = (d.months ?? []).map((m) => MONTHS[m - 1]).join(', ');
  type Line = { ok: 'yes' | 'no' | 'maybe'; text: string };
  const lines: Line[] = [];

  const moods = user.interests.filter((i) => d.interests.includes(i));
  if (user.interests.length)
    lines.push(moods.length
      ? { ok: 'yes', text: `Matches your moods: ${moods.map((i) => INTEREST[i].label.split(' ')[0]).join(', ')}` }
      : { ok: 'maybe', text: `Not your usual moods: it's more ${d.interests.slice(0, 2).map((i) => INTEREST[i].label.split(' ')[0].toLowerCase()).join(' and ')}` });
  for (const o of pickOpts) {
    const ok = needMet(d, o);
    const byStay = !!o.stay && d.needs_available.includes(o.stay) && !(o.tag && (d.tags ?? []).includes(o.tag));
    lines.push({ ok: ok ? 'yes' : 'no', text: ok ? `${o.label}${byStay ? ': stays here confirm it' : ''}` : `${o.label}: not here yet` });
  }
  lines.push(
    kind === 'great'
      ? { ok: 'yes', text: `${MONTHS_LONG[month - 1]} is one of the best months to go` }
      : kind === 'avoid'
        ? { ok: 'no', text: `${MONTHS_LONG[month - 1]} is a month to skip. Best: ${great}` }
        : { ok: 'maybe', text: `${MONTHS_LONG[month - 1]} is ${kind === 'good' ? 'a good' : 'an okay'} time. Best: ${great}` },
  );
  if (user.budget) {
    const tier = ({ low: 'budget', mid: 'mid', high: 'comfort' } as const)[user.budget];
    const usd = dayUsd(d, tier, rates?.usd_per ?? null);
    if (usd != null) {
      const limit = { low: 50, mid: 120, high: Infinity }[user.budget];
      lines.push({ ok: usd <= limit ? 'yes' : 'maybe', text: `${usd <= limit ? 'Fits' : 'Pricey for'} ${BUDGET_WORD[user.budget]}: about $${Math.round(usd)} a day, not counting your stay` });
    }
  }
  lines.push(
    d.safety === 'avoid'
      ? { ok: 'no', text: 'Romoa advises against travel here right now' }
      : d.safety === 'care'
        ? { ok: 'maybe', text: 'Take extra care: keep valuables out of sight, use ride apps at night' }
        : { ok: 'yes', text: 'No special safety warnings from Romoa' },
  );
  // The month line goes in the yellow note at the bottom, like the board.
  const monthLine = lines.find((l) => l.text.includes(MONTHS_LONG[month - 1]));
  const listed = lines.filter((l) => l !== monthLine);

  return (
    <View style={styles.fitBox}>
      <View style={{ gap: 2 }}>
        <T size={20} weight="800" style={{ letterSpacing: -0.4 }}>
          Is it right for you?
        </T>
        <T size={13} color={C.faint}>
          From your moods, needs, budget and this month
        </T>
      </View>
      <View style={{ gap: 10 }}>
        {listed.map((l) => (
          <View key={l.text} style={styles.fitItem}>
            <View style={[styles.fitDot, { backgroundColor: l.ok === 'yes' ? '#DCFCE7' : l.ok === 'maybe' ? '#FEF3C7' : '#F1F5F9' }]}>
              <Ionicons name={l.ok === 'yes' ? 'checkmark' : l.ok === 'maybe' ? 'alert' : 'remove'} size={13} color={l.ok === 'yes' ? C.green : l.ok === 'maybe' ? '#B45309' : C.faint} />
            </View>
            <T size={14} color={l.ok === 'no' ? C.faint : '#1E293B'} style={{ flex: 1, lineHeight: 20 }}>
              {l.text}
            </T>
          </View>
        ))}
      </View>
      {monthLine ? (
        <View style={styles.monthNote}>
          <T size={13} color="#33415C" style={{ lineHeight: 18 }}>
            <T size={13} weight="700">
              {kind === 'great' ? `${MONTHS_LONG[month - 1]} is a great time.` : kind === 'avoid' ? `${MONTHS_LONG[month - 1]} is a month to skip.` : `${MONTHS_LONG[month - 1]} is ${kind === 'good' ? 'a good' : 'an okay'} time.`}
            </T>
            {d.best_months ? ` Best months are ${d.best_months}.` : ''}
          </T>
        </View>
      ) : null}
      {!user.interests.length || !user.budget || !pickOpts.length ? (
        <PressableScale onPress={() => (pickOpts.length ? router.push('/needs') : router.navigate('/explore'))} accessibilityRole="link" style={{ alignSelf: 'flex-start', minHeight: 32, justifyContent: 'center' }}>
          <T size={13} weight="700" color={C.primary}>
            {pickOpts.length ? 'Add your moods and budget for a better match' : 'Pick your needs on Explore for a better match'}
          </T>
        </PressableScale>
      ) : null}
    </View>
  );
}

/** The fit score in a ring that fills in, top right of the page. */
function FitRing({ score }: { score: number }) {
  const C_LEN = 126; // 2πr for r = 20
  const v = useRef(new Animated.Value(C_LEN)).current;
  useEffect(() => {
    Animated.timing(v, { toValue: C_LEN * (1 - score / 100), duration: 1000, delay: 450, easing: Easing.bezier(0.23, 1, 0.32, 1), useNativeDriver: false }).start();
  }, [score, v]);
  return (
    <View style={{ width: 60, height: 60, alignItems: 'center', justifyContent: 'center' }} accessibilityLabel={`${score}% fit for you`}>
      <Svg width={60} height={60} viewBox="0 0 48 48" style={StyleSheet.absoluteFill as never}>
        <Circle cx={24} cy={24} r={20} stroke="#E2E8F0" strokeWidth={4} fill="none" />
        <ACircle cx={24} cy={24} r={20} stroke={C.primary} strokeWidth={4} fill="none" strokeLinecap="round" strokeDasharray={[C_LEN, C_LEN]} strokeDashoffset={v} transform="rotate(-90 24 24)" />
      </Svg>
      <T size={15} weight="800" style={{ lineHeight: 16 }}>
        {score}
      </T>
      <T size={9} weight="700" color={C.faint} style={{ letterSpacing: 0.5, lineHeight: 11 }}>
        FIT
      </T>
    </View>
  );
}

// ---------- when to go ----------
const MONTH_LOOK: Record<MonthKind, { bg: string; word: string; h: number }> = {
  great: { bg: '#1D4ED8', word: 'Great', h: 1 },
  good: { bg: '#60A5FA', word: 'Good', h: 0.72 },
  ok: { bg: '#BFDBFE', word: 'Okay', h: 0.48 },
  avoid: { bg: '#E2E8F0', word: 'Skip', h: 0.26 },
};

function Bar({ kind, on, index }: { kind: MonthKind; on: boolean; index: number }) {
  const g = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(g, { toValue: 1, duration: 600, delay: 500 + index * 25, easing: Easing.bezier(0.23, 1, 0.32, 1), useNativeDriver: false }).start();
  }, [g, index]);
  const full = 70 * MONTH_LOOK[kind].h;
  return <Animated.View style={[styles.bar, { height: g.interpolate({ inputRange: [0, 1], outputRange: [0, full] }), backgroundColor: MONTH_LOOK[kind].bg }, on && styles.barOn]} />;
}

function WhenToGo({ d, weather }: { d: DestinationDetail; weather?: string }) {
  const now = new Date().getMonth() + 1;
  const [pick, setPick] = useState(now);
  const k = monthKind(d, pick);
  const note = {
    great: 'One of the best months: the weather is at its best.',
    good: 'A good month, often with fewer people than the best months.',
    ok: 'An okay month. Check the weather before you book.',
    avoid: 'A month to skip: rains, heat or many places closed.',
  }[k];
  return (
    <View style={{ gap: 12 }}>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' }}>
        <T size={20} weight="800" style={{ letterSpacing: -0.4 }}>
          When to go
        </T>
        {d.best_months ? (
          <T size={13} weight="600" color={C.primary}>
            Best {d.best_months}
          </T>
        ) : null}
      </View>
      <View style={styles.bars} accessibilityRole="tablist">
        {MONTHS.map((m, i) => {
          const kind = monthKind(d, i + 1);
          const on = pick === i + 1;
          return (
            <PressableScale
              key={m}
              haptic="select"
              onPress={() => setPick(i + 1)}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              accessibilityLabel={`${MONTHS_LONG[i]}: ${MONTH_LOOK[kind].word}${i + 1 === now ? ', this month' : ''}`}
              outerStyle={{ flex: 1 }}
              style={styles.barCell}
            >
              <Bar kind={kind} on={on} index={i} />
              <T size={11} weight={on ? '700' : '500'} color={on ? C.ink : C.faint} style={{ textAlign: 'center' }}>
                {m.slice(0, 1)}
              </T>
            </PressableScale>
          );
        })}
      </View>
      <View style={styles.selRow}>
        <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: MONTH_LOOK[k].bg }} />
        <T size={13.5} color="#334155" style={{ flex: 1, lineHeight: 19 }}>
          <T size={13.5} weight="700">
            {MONTHS_LONG[pick - 1]} · {MONTH_LOOK[k].word}.
          </T>{' '}
          {note}
          {weather && pick === now ? ` ${weather}` : ''}
        </T>
      </View>
      <View style={styles.legend}>
        {(['great', 'good', 'ok', 'avoid'] as MonthKind[]).map((x) => (
          <View key={x} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <View style={[styles.legendDot, { backgroundColor: MONTH_LOOK[x].bg }]} />
            <T size={12} color={C.faint}>
              {MONTH_LOOK[x].word}
            </T>
          </View>
        ))}
      </View>
    </View>
  );
}

// ---------- a day here costs ----------
function DayCostCard({ d }: { d: DestinationDetail }) {
  const approx = useApprox();
  const rates = useRates();
  const { user } = useAuth();
  const cur = d.local_currency as string;
  const mine = user?.budget ? ({ low: 'budget', mid: 'mid', high: 'comfort' } as const)[user.budget] : null;
  const tiers: { key: keyof DayCost; label: string; sub: string; icon: string }[] = [
    { key: 'budget', label: 'Budget', sub: 'Street food, buses', icon: 'wallet-outline' },
    { key: 'mid', label: 'Mid-range', sub: 'Restaurants, taxis, a tour', icon: 'restaurant-outline' },
    { key: 'comfort', label: 'Comfortable', sub: 'Nice dinners, guided days', icon: 'sparkles-outline' },
  ];
  const second = (tier: keyof DayCost, local: number) => {
    const a = approx(Math.round(local * 100), cur);
    if (a) return a;
    const usd = cur !== 'USD' ? dayUsd(d, tier, rates?.usd_per ?? null) : null;
    return usd != null ? `≈ $${Math.round(usd)}` : null;
  };
  return (
    <View style={{ gap: 10 }}>
      <View style={{ gap: 2, marginBottom: 2 }}>
        <T size={20} weight="800" style={{ letterSpacing: -0.4 }}>
          A day here costs about
        </T>
        <T size={13} color={C.faint}>
          Per person, not counting your stay
        </T>
      </View>
      {tiers.map((t, i) => {
        const v = d.day_cost?.[t.key];
        if (v == null) return null;
        const on = mine === t.key;
        const other = second(t.key, v);
        return (
          <FadeIn key={t.key} index={i}>
            <View style={[styles.costRow, on ? styles.costOn : null]} accessibilityLabel={`${t.label}: ${money(Math.round(v * 100), cur)} a day${other ? `, ${other}` : ''}${on ? ', your budget' : ''}`}>
              <View style={{ flex: 1, gap: 2 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <T size={15} weight="700">
                    {t.label}
                  </T>
                  {on ? (
                    <View style={styles.youTag}>
                      <T size={10.5} weight="700" color={C.white} style={{ letterSpacing: 0.6 }}>
                        YOUR BUDGET
                      </T>
                    </View>
                  ) : null}
                </View>
                <T size={13} color={C.faint}>
                  {t.sub}
                </T>
              </View>
              <View style={{ alignItems: 'flex-end', gap: 1 }}>
                <T size={17} weight="800">
                  {money(Math.round(v * 100), cur)}
                </T>
                {other ? (
                  <T size={12} color={C.faint}>
                    {other}
                  </T>
                ) : null}
              </View>
            </View>
          </FadeIn>
        );
      })}
    </View>
  );
}

export default function DestinationScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const { user } = useAuth();
  const toast = useToast();
  const insets = useSafeAreaInsets();
  const scrollY = useRef(new Animated.Value(0)).current;
  const scroller = useRef<ScrollView>(null);
  const staysY = useRef(0);

  const dest = useAsync(() => api.destination(slug), [slug, user?.needs.join(',')]);
  const extra = useAsync(
    async () => {
      const [stays, services, places, comments, all] = await Promise.all([
        api.stays(slug),
        api.services(slug),
        api.places(slug),
        api.comments(slug),
        api.destinations(),
      ]);
      return { stays, services, places, comments, rank: all.findIndex((d) => d.slug === slug) + 1 };
    },
    [slug, user?.needs.join(',')],
  );

  const [saved, setSaved] = useState<boolean | null>(null);
  const [filter, setFilter] = useState<TravellerType>('');
  const [draft, setDraft] = useState('');
  const [posting, setPosting] = useState(false);
  const [comments, setComments] = useState<Comment[] | null>(null);
  const [rated, setRated] = useState<{ rating: number | null; rating_count: number; my_rating: number | null } | null>(null);
  const rates = useRates();
  const [picks] = useMyNeeds(user?.needs ?? []);
  const pickOpts = picks.map(needOption).filter((o): o is NeedOption => !!o);

  const services = useMemo(() => {
    const by = new Map<BusinessKind, ServiceCard[]>();
    for (const s of extra.data?.services ?? []) by.set(s.kind, [...(by.get(s.kind) ?? []), s]);
    return [...by.entries()];
  }, [extra.data?.services]);

  if (dest.loading) return <Loading />;
  if (dest.error || !dest.data) {
    return (
      <View style={{ flex: 1, paddingTop: insets.top, backgroundColor: C.page }}>
        <View style={{ padding: 20 }}>
          <RoundButton icon="chevron-back" label="Back" onPress={() => router.back()} />
        </View>
        <ErrorState message={dest.error?.message ?? 'Destination not found.'} onRetry={() => dest.reload()} />
      </View>
    );
  }
  const d = dest.data;
  if (d.status === 'soon') return <ComingSoon d={d} />;
  const isSaved = saved ?? d.saved;
  const fitScore = user ? fitFor(d, { interests: user.interests, needs: user.needs, budget: user.budget, picks: pickOpts }, new Date().getMonth() + 1, rates?.usd_per ?? null).score : null;
  const allComments = comments ?? extra.data?.comments ?? [];
  const shownComments = filter ? allComments.filter((c) => c.traveller_type === filter) : allComments;
  const g = gradientFor(d.slug, (extra.data?.rank ?? 1) - 1);
  const know = (label: string) => d.know.find((k) => k.label.toLowerCase() === label.toLowerCase())?.value;
  const wanted = user?.needs ?? [];
  const fitStays = (extra.data?.stays ?? []).filter((s) => s.fit != null && s.fit >= 60).slice(0, 3);
  const staysToShow = fitStays.length ? fitStays : (extra.data?.stays ?? []).slice(0, 3);
  const shots = (extra.data?.places ?? []).filter((p) => p.kind === 'photo' && p.photo_url).slice(0, 8);
  const todo = (extra.data?.places ?? []).filter((p) => p.kind !== 'quiet' && !(p.kind === 'photo' && p.photo_url)).slice(0, 6);

  const rating = rated ?? { rating: d.rating, rating_count: d.rating_count, my_rating: d.my_rating };
  const rate = async (n: number) => {
    haptic.firm();
    const before = rated;
    setRated({ ...rating, my_rating: n });
    try {
      setRated(await api.rate(d.slug, n));
      toast(`You rated ${d.name} ${n} ${n === 1 ? 'star' : 'stars'}. Thank you!`);
    } catch (e) {
      setRated(before);
      toast(errorMessage(e), 'error');
    }
  };

  const toggleSave = async () => {
    const on = !isSaved;
    haptic.firm();
    setSaved(on);
    try {
      await api.saveDestination(d.slug, on);
      toast(on ? `Saved ${d.name}` : `Removed ${d.name} from saved`, on ? 'ok' : 'info');
    } catch (e) {
      setSaved(!on);
      toast(errorMessage(e), 'error');
    }
  };

  const post = async () => {
    const text = draft.trim();
    if (!text) return;
    setPosting(true);
    try {
      const c = await api.addComment(d.slug, text, filter);
      haptic.success();
      smooth();
      setComments([c, ...allComments]);
      setDraft('');
      Keyboard.dismiss();
    } catch (e) {
      toast(errorMessage(e), 'error');
    } finally {
      setPosting(false);
    }
  };

  const toggleHelpful = async (c: Comment) => {
    const on = !c.helpful;
    const patch = (x: Comment): Comment => (x.id === c.id ? { ...x, helpful: on, helpful_count: x.helpful_count + (on ? 1 : -1) } : x);
    setComments(allComments.map(patch));
    try {
      const r = await api.helpful(c.id, on);
      setComments((list) => (list ?? allComments).map((x) => (x.id === c.id ? { ...x, ...r } : x)));
    } catch (e) {
      setComments(allComments);
      toast(errorMessage(e), 'error');
    }
  };

  const heroStyle = {
    transform: [
      { translateY: scrollY.interpolate({ inputRange: [-200, 0, HERO], outputRange: [-100, 0, HERO * 0.4], extrapolate: 'clamp' }) },
      { scale: scrollY.interpolate({ inputRange: [-200, 0], outputRange: [1.5, 1], extrapolate: 'clamp' }) },
    ],
  };

  return (
    <View style={{ flex: 1, backgroundColor: C.page }}>
      <Animated.ScrollView
        ref={scroller}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        scrollEventThrottle={16}
        onScroll={Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], { useNativeDriver: true })}
        contentContainerStyle={{ paddingBottom: insets.bottom + 120 }}
      >
        <Animated.View style={[{ height: HERO }, heroStyle]}>
          <LinearGradient colors={g} start={{ x: 0.2, y: 0 }} end={{ x: 0.8, y: 1 }} style={StyleSheet.absoluteFill} />
          {d.photos && d.photos.length ? (
            <HeroPhotos photos={d.photos} name={d.name} />
          ) : d.cover_url ? (
            <Image source={{ uri: mediaUrl(d.cover_url) }} style={StyleSheet.absoluteFill} accessibilityIgnoresInvertColors />
          ) : (
            <>
              <View style={styles.sun} />
              <View style={[styles.hill, { left: -80, bottom: -170 }]} />
              <View style={[styles.hill, { right: -90, bottom: -190, opacity: 0.25 }]} />
            </>
          )}
        </Animated.View>

        <View style={styles.sheet}>
          {d.alert ? <AlertBanner kind={d.alert.kind} body={d.alert.body} /> : null}
          <FadeIn style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 14 }}>
            <View style={{ flex: 1, gap: 4 }}>
              <T size={32} weight="800" style={{ letterSpacing: -1, lineHeight: 38 }}>
                {d.name}
              </T>
              <T size={14} color={C.faint}>
                {[d.country, d.tagline].filter(Boolean).join(' · ')}
              </T>
            </View>
            {fitScore != null ? <FitRing score={fitScore} /> : null}
          </FadeIn>

          {user ? (
            <FadeIn index={1}>
              <RightForYou d={d} user={user} />
            </FadeIn>
          ) : null}

          {d.months?.length ? (
            <FadeIn index={2}>
              <WhenToGo d={d} weather={know('Weather')} />
            </FadeIn>
          ) : null}

          {d.day_cost?.budget && d.local_currency ? (
            <FadeIn index={2}>
              <DayCostCard d={d} />
            </FadeIn>
          ) : null}

          <FadeIn index={3}>
            <PressableScale onPress={() => router.push(`/local/${d.slug}`)} accessibilityRole="button" style={styles.tipsLink}>
              <View style={styles.tipsIcon}>
                <Ionicons name="bulb-outline" size={19} color={C.primary} />
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <T size={15} weight="700">
                  Local tips for {d.name}
                </T>
                <T size={13} color={C.faint}>
                  Money, safety, getting around
                </T>
              </View>
              <Ionicons name="chevron-forward" size={18} color={C.slate} />
            </PressableScale>
          </FadeIn>

          <FadeIn index={3} style={{ gap: 10 }}>
            <SectionHead title="Key facts" pad={0} />
            <View style={styles.facts}>
              {[
                ['Best time', d.best_months || '—'],
                ['Stays from', d.from_price_cents != null && d.currency ? `${money(d.from_price_cents, d.currency)} / night` : '—'],
                ['Currency', know('Currency') ?? '—'],
                ['Plugs', know('Plugs') ?? '—'],
                ['Entry', know('Entry') ?? '—'],
                ['Emergency', d.emergency[0]?.number ?? '—'],
              ].map(([label, value]) => (
                <View key={label} style={styles.fact}>
                  <T size={11} weight="600" color={C.faint}>
                    {label}
                  </T>
                  <T size={13} weight="700" lines={2}>
                    {value}
                  </T>
                </View>
              ))}
            </View>
            <PressableScale onPress={() => router.push({ pathname: '/safety', params: { place: d.slug } })} style={styles.safety}>
              <Ionicons name="shield-checkmark" size={18} color={C.redDark} />
              <T size={14} weight="700" color={C.redDark} style={{ flex: 1 }}>
                Safety & SOS in {d.name}
              </T>
              <Ionicons name="chevron-forward" size={16} color={C.redDark} />
            </PressableScale>
          </FadeIn>

          {shots.length ? (
            <FadeIn index={3} style={{ gap: 10 }}>
              <SectionHead title="Photo spots" action="See on map" onAction={() => router.navigate({ pathname: '/map', params: { dest: d.slug, cat: 'photo' } })} pad={0} />
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.bleed} contentContainerStyle={styles.hRow}>
                {shots.map((p) => (
                  <PressableScale
                    key={p.id}
                    onPress={() => router.navigate({ pathname: '/map', params: { dest: d.slug, focus: `place:${p.id}` } })}
                    accessibilityLabel={`${p.name}, photo spot${p.best_time ? `, best at ${p.best_time}` : ''}`}
                    style={[styles.shot, shadowSoft]}
                  >
                    <Image source={{ uri: mediaUrl(p.photo_url) }} style={StyleSheet.absoluteFill} resizeMode="cover" accessibilityIgnoresInvertColors />
                    <LinearGradient colors={['transparent', 'rgba(2,6,23,0.78)']} style={StyleSheet.absoluteFill} />
                    {p.best_time ? (
                      <View style={styles.shotTime}>
                        <Ionicons name="sunny-outline" size={11} color={C.white} />
                        <T size={11} weight="700" color={C.white}>
                          {p.best_time}
                        </T>
                      </View>
                    ) : null}
                    <View style={{ position: 'absolute', left: 12, right: 12, bottom: 12, gap: 2 }}>
                      <T size={14} weight="700" color={C.white} lines={2}>
                        {p.name}
                      </T>
                      {p.note ? (
                        <T size={11} color="rgba(255,255,255,0.85)" lines={1}>
                          {p.note}
                        </T>
                      ) : null}
                      {p.photo_credit ? (
                        <T size={9} color="rgba(255,255,255,0.65)" lines={1}>
                          Photo: {p.photo_credit}
                        </T>
                      ) : null}
                    </View>
                  </PressableScale>
                ))}
              </ScrollView>
            </FadeIn>
          ) : null}

          {todo.length ? (
            <FadeIn index={3} style={{ gap: 10 }}>
              <SectionHead title="Things to do" action="See on map" onAction={() => router.navigate({ pathname: '/map', params: { dest: d.slug } })} pad={0} />
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.bleed} contentContainerStyle={styles.hRow}>
                {todo.map((p) => {
                  const spot = SPOT[p.kind];
                  return (
                    <PressableScale
                      key={p.id}
                      onPress={() => router.navigate({ pathname: '/map', params: { dest: d.slug, focus: `place:${p.id}` } })}
                      style={[styles.todo, shadowSoft]}
                    >
                      <View style={[styles.todoIcon, { backgroundColor: spot.color }]}>
                        <Ionicons name={spot.icon} size={16} color={C.white} />
                      </View>
                      <T size={11} weight="700" color={spot.color}>
                        {p.tag || spot.label}
                      </T>
                      <T size={14} weight="700" lines={1}>
                        {p.name}
                      </T>
                      <T size={12} color={C.muted} lines={1}>
                        {p.best_time ? `Best ${p.best_time}` : p.note}
                      </T>
                    </PressableScale>
                  );
                })}
              </ScrollView>
            </FadeIn>
          ) : null}

          <View
            onLayout={(e) => {
              staysY.current = e.nativeEvent.layout.y;
            }}
          >
            <FadeIn index={4} style={{ gap: 10 }}>
              <SectionHead
                title={fitStays.length ? 'Stays that fit you' : 'Stays'}
                action="Book"
                onAction={() => router.navigate({ pathname: '/book', params: { dest: d.slug } })}
                pad={0}
              />
              {extra.loading ? <Loading /> : null}
              {staysToShow.map((s) => (
                <PressableScale key={s.id} onPress={() => router.push(`/stay/${s.id}`)} style={[styles.stay, shadowSoft]}>
                  <LinearGradient colors={gradientFor(s.name)} style={styles.stayTile}>
                    <Ionicons name="bed" size={22} color={C.white} />
                  </LinearGradient>
                  <View style={{ flex: 1, gap: 2 }}>
                    <View style={styles.between}>
                      <T size={15} weight="700" lines={1} style={{ flex: 1 }}>
                        {s.name}
                      </T>
                      {s.fit != null ? (
                        <View style={styles.amber}>
                          <T size={12} weight="700" color={C.amberInk}>
                            {s.fit}
                          </T>
                        </View>
                      ) : null}
                    </View>
                    <T size={12} color={C.muted} lines={1}>
                      {[s.address, s.rating != null ? `${s.rating} · ${s.review_count} reviews` : null, s.needs_verified ? 'Verified' : null].filter(Boolean).join(' · ')}
                    </T>
                    <T size={12} weight="600" color="#1E3A8A" lines={1}>
                      {s.needs_supported.slice(0, 3).map((n) => needInfo(n).label.split(' ')[0]).join(' · ')}
                    </T>
                    <T size={13} color={C.muted}>
                      <T size={14} weight="700">
                        {money(s.from_price_cents, s.currency)}
                      </T>{' '}
                      / night
                    </T>
                  </View>
                </PressableScale>
              ))}
            </FadeIn>
          </View>

          {services.length ? (
            <FadeIn index={5} style={{ gap: 10 }}>
              <SectionHead title="Services here" action="See all" onAction={() => router.navigate({ pathname: '/book', params: { dest: d.slug, focus: 'services' } })} pad={0} />
              <View style={styles.svcGrid}>
                {services.map(([kind, list]) => {
                  const m = serviceMeta(kind);
                  return (
                    <PressableScale
                      key={kind}
                      outerStyle={{ width: '48.5%' }}
                      onPress={() => (list.length === 1 ? router.push(`/service/${list[0].id}`) : router.navigate({ pathname: '/book', params: { dest: d.slug, focus: 'services', cat: kind } }))}
                      style={styles.svc}
                    >
                      <View style={[styles.todoIcon, { backgroundColor: m.color }]}>
                        <Ionicons name={m.icon} size={16} color={C.white} />
                      </View>
                      <View style={{ flex: 1 }}>
                        <T size={14} weight="700" lines={1}>
                          {m.plural}
                        </T>
                        <T size={12} color={C.muted} lines={1}>
                          {list[0].tagline || KIND[kind]}
                        </T>
                      </View>
                    </PressableScale>
                  );
                })}
              </View>
            </FadeIn>
          ) : null}

          <FadeIn index={6} style={styles.rateRow}>
            <View style={{ flex: 1 }}>
              <T size={15} weight="700">
                {rating.rating != null ? `${rating.rating.toFixed(1)} / 5` : 'No ratings yet'}
                <T size={13} color={C.muted}>
                  {' '}
                  · {rating.rating_count} {rating.rating_count === 1 ? 'rating' : 'ratings'}
                </T>
              </T>
              <T size={12} color={C.muted}>
                {rating.my_rating ? 'Your rating · tap to change' : 'Been here? Rate it'}
              </T>
            </View>
            <View style={{ flexDirection: 'row', gap: 2 }} accessibilityRole="radiogroup" accessibilityLabel={`Rate ${d.name}`}>
              {[1, 2, 3, 4, 5].map((n) => (
                <PressableScale key={n} haptic={false} onPress={() => rate(n)} accessibilityRole="radio" accessibilityState={{ checked: rating.my_rating === n }} accessibilityLabel={`${n} out of 5`} style={[styles.starBtn, rating.my_rating === n && { backgroundColor: C.ink, borderColor: C.ink }]}>
                  <T size={15} weight="700" color={rating.my_rating === n ? C.white : C.ink}>
                    {n}
                  </T>
                </PressableScale>
              ))}
            </View>
          </FadeIn>

          <FadeIn index={6} style={{ gap: 12 }}>
            <SectionHead title="Travellers say" sub={`${allComments.length} comments`} pad={0} />
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.bleed} contentContainerStyle={styles.hRowChips}>
              {FILTERS.map((f) => (
                <Chip
                  key={f.key || 'all'}
                  label={f.label}
                  on={filter === f.key}
                  small
                  onPress={() => {
                    smooth();
                    setFilter(f.key);
                  }}
                />
              ))}
            </ScrollView>
            <View style={[styles.composer, shadowSoft]}>
              <View style={styles.avatar}>
                <T size={14} weight="700" color={C.white}>
                  {(user?.full_name ?? 'R').slice(0, 1).toUpperCase()}
                </T>
              </View>
              <TextInput
                value={draft}
                onChangeText={setDraft}
                placeholder={`Share a tip about ${d.name}`}
                placeholderTextColor={C.faint}
                accessibilityLabel={`Write a comment about ${d.name}`}
                multiline
                maxLength={1000}
                style={styles.input}
              />
              <PressableScale onPress={post} disabled={!draft.trim() || posting} haptic="firm" style={styles.post}>
                <T size={14} weight="700" color={C.white}>
                  {posting ? '…' : 'Post'}
                </T>
              </PressableScale>
            </View>
            {filter ? (
              <T size={12} color={C.muted}>
                Your comment will be tagged “{TRAVELLER[filter as Exclude<TravellerType, ''>]}”.
              </T>
            ) : null}
            {shownComments.length === 0 ? (
              <T size={14} color={C.muted}>
                No comments here yet. Be the first to share a tip.
              </T>
            ) : (
              shownComments.slice(0, 12).map((c) => (
                <View key={c.id} style={styles.comment}>
                  <View style={styles.between}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
                      <View style={[styles.avatar, { backgroundColor: c.mine ? C.primary : '#94A3B8' }]}>
                        <T size={14} weight="700" color={C.white}>
                          {c.author_name.slice(0, 1).toUpperCase()}
                        </T>
                      </View>
                      <View style={{ flex: 1 }}>
                        <T size={13} weight="700">
                          {c.author_name}
                          {c.mine ? ' (you)' : ''}
                        </T>
                        <T size={12} color={C.faint}>
                          {ago(c.created_at)}
                        </T>
                      </View>
                    </View>
                    {c.traveller_type ? (
                      <View style={styles.amber}>
                        <T size={11} weight="700" color={C.amberInk}>
                          {TRAVELLER[c.traveller_type as Exclude<TravellerType, ''>]}
                        </T>
                      </View>
                    ) : null}
                  </View>
                  <T size={14} color="#1E293B" style={{ lineHeight: 20 }}>
                    {c.body}
                  </T>
                  <PressableScale onPress={() => toggleHelpful(c)} haptic="select" style={[styles.helpful, c.helpful ? styles.helpfulOn : null]}>
                    <Ionicons name={c.helpful ? 'thumbs-up' : 'thumbs-up-outline'} size={14} color={c.helpful ? C.primary : C.muted} />
                    <T size={12} weight="700" color={c.helpful ? C.primary : C.muted}>
                      Helpful · {c.helpful_count}
                    </T>
                  </PressableScale>
                </View>
              ))
            )}
          </FadeIn>
        </View>
      </Animated.ScrollView>

      <View style={[styles.topBar, { top: insets.top + 8 }]}>
        <RoundButton icon="chevron-back" label="Back" light onPress={() => (router.canGoBack() ? router.back() : router.replace('/explore'))} />
        <RoundButton icon={isSaved ? 'bookmark' : 'bookmark-outline'} label={isSaved ? 'Saved' : 'Save'} light onPress={toggleSave} />
      </View>

      <View style={[styles.bottom, { paddingBottom: Math.max(insets.bottom, 14) + 12 }]}>
        <View style={{ gap: 1, minWidth: 110 }}>
          <T size={13} color={C.faint}>
            Stays from
          </T>
          <T size={16} weight="800">
            {d.from_price_cents != null && d.currency ? money(d.from_price_cents, d.currency) : '—'}{' '}
            <T size={13} weight="500" color={C.faint}>
              / night
            </T>
          </T>
        </View>
        <PressableScale
          outerStyle={{ flex: 1 }}
          haptic="firm"
          onPress={() => router.navigate({ pathname: '/book', params: { dest: d.slug } })}
          style={styles.primaryBtn}
        >
          <T size={15} weight="700" color={C.white}>
            {extra.data ? `See ${extra.data.stays.length} ${extra.data.stays.length === 1 ? 'stay' : 'stays'}` : 'See stays'}
          </T>
        </PressableScale>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  sun: { position: 'absolute', right: 48, top: '30%', width: 64, height: 64, borderRadius: 32, backgroundColor: '#FFF7ED', opacity: 0.85 },
  hill: { position: 'absolute', width: 340, height: 300, borderRadius: 170, backgroundColor: 'rgba(255,255,255,0.35)' },
  heroFoot: { position: 'absolute', left: 16, right: 16, bottom: 42, flexDirection: 'row', alignItems: 'center', gap: 10 },
  heroDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.5)' },
  heroDotOn: { width: 16, backgroundColor: '#fff' },
  tags: { position: 'absolute', left: 20, right: 20, flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  glassTag: { paddingHorizontal: 10, height: 28, borderRadius: 14, backgroundColor: 'rgba(15,23,42,0.3)', justifyContent: 'center' },
  sheet: { marginTop: -30, borderTopLeftRadius: 24, borderTopRightRadius: 24, backgroundColor: C.page, padding: 24, gap: 24 },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  likeRow: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', minHeight: 40, paddingHorizontal: 12, borderRadius: 20, backgroundColor: C.white, borderWidth: 1, borderColor: C.line, marginTop: 4 },
  rateRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 6, padding: 12, borderRadius: 18, backgroundColor: C.white, borderWidth: 1, borderColor: C.line },
  starBtn: { width: 34, height: 36, borderRadius: 10, borderWidth: 1, borderColor: C.line, alignItems: 'center', justifyContent: 'center' },
  fitScore: { width: 62, height: 62, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  whenCard: { padding: 14, borderRadius: 20, backgroundColor: C.white, borderWidth: 1, borderColor: C.line, gap: 10 },
  monthRow: { flexDirection: 'row', gap: 4 },
  monthCell: { height: 40, borderRadius: 10, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: 'transparent' },
  monthOn: { borderColor: C.ink },
  monthTag: { paddingHorizontal: 9, paddingVertical: 3, borderRadius: 8 },
  legend: { flexDirection: 'row', gap: 14, flexWrap: 'wrap' },
  legendDot: { width: 10, height: 10, borderRadius: 3 },
  costCard: { borderRadius: 20, backgroundColor: C.white, borderWidth: 1, borderColor: C.line, overflow: 'hidden' },
  costRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 14, borderRadius: 16, borderWidth: 1.5, borderColor: C.line, backgroundColor: C.white },
  costLine: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line },
  costOn: { backgroundColor: '#EEF4FF', borderColor: C.primary },
  costIcon: { width: 38, height: 38, borderRadius: 12, backgroundColor: C.soft, alignItems: 'center', justifyContent: 'center' },
  youTag: { height: 22, paddingHorizontal: 8, borderRadius: 11, backgroundColor: C.primary, justifyContent: 'center' },
  fitBox: { padding: 18, borderRadius: 18, backgroundColor: C.white, borderWidth: 1, borderColor: C.line, gap: 14 },
  amber: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 9, backgroundColor: C.amberSoft },
  fitGrid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 8 },
  fitItem: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  fitDot: { width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  monthNote: { paddingVertical: 12, paddingHorizontal: 14, borderRadius: 12, backgroundColor: '#FFF4CC', borderWidth: 1, borderColor: '#FFD966' },
  bars: { height: 92, flexDirection: 'row', gap: 4, alignItems: 'flex-end' },
  barCell: { height: 92, justifyContent: 'flex-end', gap: 6, width: '100%' },
  bar: { borderRadius: 6 },
  barOn: { borderWidth: 2, borderColor: C.ink },
  selRow: { paddingVertical: 12, paddingHorizontal: 14, borderRadius: 14, backgroundColor: C.white, borderWidth: 1, borderColor: C.line, flexDirection: 'row', alignItems: 'center', gap: 12 },
  tipsLink: { paddingVertical: 14, paddingHorizontal: 16, borderRadius: 16, backgroundColor: C.white, borderWidth: 1, borderColor: C.line, flexDirection: 'row', alignItems: 'center', gap: 12 },
  tipsIcon: { width: 38, height: 38, borderRadius: 12, backgroundColor: '#EEF4FF', alignItems: 'center', justifyContent: 'center' },
  facts: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  fact: { width: '31.6%', padding: 10, borderRadius: 14, backgroundColor: C.white, borderWidth: 1, borderColor: C.line, gap: 2 },
  safety: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14, borderRadius: 16, backgroundColor: C.redSoft },
  bleed: { marginHorizontal: -20 },
  hRow: { paddingHorizontal: 20, gap: 10, paddingBottom: 6 },
  hRowChips: { paddingHorizontal: 20, gap: 8 },
  todo: { width: 150, padding: 12, borderRadius: 18, backgroundColor: C.white, borderWidth: 1, borderColor: C.line, gap: 4 },
  shot: { width: 190, height: 230, borderRadius: 20, overflow: 'hidden', backgroundColor: '#E2E8F0' },
  shotTime: {
    position: 'absolute',
    top: 10,
    left: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: 'rgba(15,23,42,0.55)',
  },
  todoIcon: { width: 34, height: 34, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  stay: { flexDirection: 'row', gap: 12, padding: 10, borderRadius: 20, backgroundColor: C.white, borderWidth: 1, borderColor: C.line },
  stayTile: { width: 76, height: 76, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  svcGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'space-between' },
  svc: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, borderRadius: 16, backgroundColor: C.white, borderWidth: 1, borderColor: C.line },
  composer: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 8, borderRadius: 18, backgroundColor: C.white, borderWidth: 1, borderColor: C.line },
  avatar: { width: 34, height: 34, borderRadius: 17, backgroundColor: C.primary, alignItems: 'center', justifyContent: 'center' },
  input: { flex: 1, fontSize: 14, color: C.ink, maxHeight: 90, paddingVertical: 6 },
  post: { height: 38, paddingHorizontal: 14, borderRadius: 12, backgroundColor: C.primary, alignItems: 'center', justifyContent: 'center' },
  comment: { padding: 12, borderRadius: 18, backgroundColor: C.white, borderWidth: 1, borderColor: C.line, gap: 8 },
  helpful: { flexDirection: 'row', alignItems: 'center', gap: 5, alignSelf: 'flex-start', height: 30, paddingHorizontal: 10, borderRadius: 15, backgroundColor: '#F1F5F9' },
  helpfulOn: { backgroundColor: C.soft },
  topBar: { position: 'absolute', left: 20, right: 20, flexDirection: 'row', justifyContent: 'space-between' },
  bottom: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingTop: 14, paddingHorizontal: 24, borderTopWidth: 1, borderTopColor: C.line, backgroundColor: C.white, flexDirection: 'row', alignItems: 'center', gap: 14 },
  bottomInner: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 8 },
  ghostBtn: { height: 54, borderRadius: 18, borderWidth: 1.5, borderColor: C.edge, alignItems: 'center', justifyContent: 'center', backgroundColor: C.white },
  primaryBtn: { height: 52, borderRadius: 16, backgroundColor: C.ink, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, width: '100%' },
});

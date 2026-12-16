import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useRef, useState } from 'react';
import { Animated, Image, Keyboard, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AlertBanner, ComingSoon } from '../../src/ComingSoon';
import { api, errorMessage, mediaUrl } from '../../src/api';
import { useAuth } from '../../src/auth';
import { KIND, money, needInfo } from '../../src/format';
import { INTEREST, SPOT, SectionHead, TRAVELLER, ago, countLabel, gradientFor, serviceMeta, shadowCard, shadowSoft } from '../../src/kit';
import type { BusinessKind, Comment, ServiceCard, TravellerType } from '../../src/types';
import { C, Chip, ErrorState, FadeIn, Glass, Loading, PressableScale, RoundButton, T, haptic, smooth, useToast } from '../../src/ui';
import { useAsync } from '../../src/useAsync';

const HERO = 300;
const FILTERS: { key: TravellerType; label: string }[] = [
  { key: '', label: 'All' },
  { key: 'family', label: 'Families' },
  { key: 'halal', label: 'Halal' },
  { key: 'solo', label: 'Solo women' },
  { key: 'access', label: 'Step-free' },
];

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

  const [liked, setLiked] = useState<{ on: boolean; count: number } | null>(null);
  const [saved, setSaved] = useState<boolean | null>(null);
  const [filter, setFilter] = useState<TravellerType>('');
  const [draft, setDraft] = useState('');
  const [posting, setPosting] = useState(false);
  const [comments, setComments] = useState<Comment[] | null>(null);
  const [rated, setRated] = useState<{ rating: number | null; rating_count: number; my_rating: number | null } | null>(null);
  const heart = useRef(new Animated.Value(1)).current;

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
  const isLiked = liked?.on ?? d.liked;
  const likeCount = liked?.count ?? d.like_count;
  const isSaved = saved ?? d.saved;
  const allComments = comments ?? extra.data?.comments ?? [];
  const shownComments = filter ? allComments.filter((c) => c.traveller_type === filter) : allComments;
  const g = gradientFor(d.slug, (extra.data?.rank ?? 1) - 1);
  const know = (label: string) => d.know.find((k) => k.label.toLowerCase() === label.toLowerCase())?.value;
  const wanted = user?.needs ?? [];
  const fitStays = (extra.data?.stays ?? []).filter((s) => s.fit != null && s.fit >= 60).slice(0, 3);
  const staysToShow = fitStays.length ? fitStays : (extra.data?.stays ?? []).slice(0, 3);
  const todo = (extra.data?.places ?? []).filter((p) => p.kind !== 'quiet').slice(0, 6);

  const toggleLike = async () => {
    const on = !isLiked;
    haptic.firm();
    Animated.sequence([
      Animated.spring(heart, { toValue: 1.35, useNativeDriver: true, speed: 40, bounciness: 0 }),
      Animated.spring(heart, { toValue: 1, useNativeDriver: true, speed: 14, bounciness: 14 }),
    ]).start();
    setLiked({ on, count: likeCount + (on ? 1 : -1) });
    try {
      const r = await api.like(d.slug, on);
      setLiked({ on: r.liked, count: r.like_count });
    } catch (e) {
      setLiked({ on: !on, count: likeCount });
      toast(errorMessage(e), 'error');
    }
  };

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
          {d.cover_url ? (
            <Image source={{ uri: mediaUrl(d.cover_url) }} style={StyleSheet.absoluteFill} accessibilityIgnoresInvertColors />
          ) : (
            <>
              <View style={styles.sun} />
              <View style={[styles.hill, { left: -80, bottom: -170 }]} />
              <View style={[styles.hill, { right: -90, bottom: -190, opacity: 0.25 }]} />
            </>
          )}
          <View style={[styles.tags, { top: insets.top + 70 }]}>
            {d.interests.slice(0, 4).map((i) => (
              <View key={i} style={styles.glassTag}>
                <T size={12} weight="700" color={C.white}>
                  {INTEREST[i].label.split(' ')[0]}
                </T>
              </View>
            ))}
          </View>
        </Animated.View>

        <View style={styles.sheet}>
          {d.alert ? <AlertBanner kind={d.alert.kind} body={d.alert.body} /> : null}
          <FadeIn style={{ gap: 6 }}>
            <T size={30} weight="700" style={{ letterSpacing: -0.8, lineHeight: 36 }}>
              {d.name}
            </T>
            <T size={14} color={C.muted}>
              {[d.country, d.tagline, extra.data?.rank ? `#${extra.data.rank} trending` : null].filter(Boolean).join(' · ')}
            </T>
            <PressableScale onPress={toggleLike} haptic={false} accessibilityRole="button" accessibilityState={{ selected: isLiked }} style={styles.likeRow}>
              <Animated.View style={{ transform: [{ scale: heart }] }}>
                <Ionicons name={isLiked ? 'heart' : 'heart-outline'} size={20} color={C.red} />
              </Animated.View>
              <T size={14} weight="700">
                {isLiked ? 'You like this' : 'Like'} · {countLabel(likeCount)}
              </T>
              <T size={14} color={C.muted}>
                · {countLabel(allComments.length)} comments
              </T>
            </PressableScale>
            <View style={styles.rateRow}>
              <View style={{ flex: 1 }}>
                <T size={15} weight="700">
                  {rating.rating != null ? `★ ${rating.rating.toFixed(1)}` : 'No ratings yet'}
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
                  <PressableScale key={n} haptic={false} onPress={() => rate(n)} accessibilityRole="radio" accessibilityState={{ checked: rating.my_rating === n }} accessibilityLabel={`${n} stars`} style={styles.starBtn}>
                    <T size={24} color={(rating.my_rating ?? 0) >= n ? '#F59E0B' : '#CBD5E1'} style={{ lineHeight: 28 }}>
                      ★
                    </T>
                  </PressableScale>
                ))}
              </View>
            </View>
          </FadeIn>

          {wanted.length ? (
            <FadeIn index={1} style={styles.fitBox}>
              <View style={styles.between}>
                <T size={16} weight="700" color="#1E3A8A">
                  Why it fits you
                </T>
                <View style={styles.amber}>
                  <T size={12} weight="700" color={C.amberInk}>
                    {d.fit_count ? `${d.fit_count} ${d.fit_count === 1 ? 'stay scores' : 'stays score'} 100` : 'No full match yet'}
                  </T>
                </View>
              </View>
              <View style={styles.fitGrid}>
                {wanted.map((n) => {
                  const ok = d.needs_available.includes(n);
                  return (
                    <View key={n} style={styles.fitItem}>
                      <Ionicons name={ok ? 'checkmark-circle' : 'close-circle'} size={16} color={ok ? C.green : '#B45309'} />
                      <T size={13} color={ok ? C.ink : C.muted} style={{ flex: 1 }}>
                        {ok ? needInfo(n).met : needInfo(n).unmet}
                      </T>
                    </View>
                  );
                })}
              </View>
              <T size={12} color={C.muted}>
                From what the stays confirm and the needs you picked
              </T>
            </FadeIn>
          ) : null}

          <FadeIn index={2} style={{ gap: 10 }}>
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
                      {[s.address, s.rating != null ? `★ ${s.rating} (${s.review_count})` : null, s.needs_verified ? '✓ Verified' : null].filter(Boolean).join(' · ')}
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

          <FadeIn index={6} style={{ gap: 12 }}>
            <SectionHead title="Travellers say" sub={`${allComments.length} comments · ${countLabel(likeCount)} likes`} pad={0} />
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

      <Glass style={[styles.bottom, shadowCard, { bottom: Math.max(insets.bottom, 12) + 8 }]}>
        <View style={styles.bottomInner}>
          <PressableScale
            outerStyle={{ flex: 1 }}
            onPress={() => scroller.current?.scrollTo({ y: HERO + staysY.current - 120, animated: true })}
            style={styles.ghostBtn}
          >
            <T size={15} weight="700" color={C.primary}>
              See stays
            </T>
          </PressableScale>
          <PressableScale
            outerStyle={{ flex: 1.4 }}
            haptic="firm"
            onPress={() => router.push({ pathname: '/trip/new', params: { dest: d.slug } })}
            style={styles.primaryBtn}
          >
            <Ionicons name="add-circle" size={18} color={C.white} />
            <T size={15} weight="700" color={C.white}>
              Plan a trip here
            </T>
          </PressableScale>
        </View>
      </Glass>
    </View>
  );
}

const styles = StyleSheet.create({
  sun: { position: 'absolute', right: 48, top: '30%', width: 64, height: 64, borderRadius: 32, backgroundColor: '#FFF7ED', opacity: 0.85 },
  hill: { position: 'absolute', width: 340, height: 300, borderRadius: 170, backgroundColor: 'rgba(255,255,255,0.35)' },
  tags: { position: 'absolute', left: 20, right: 20, flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  glassTag: { paddingHorizontal: 10, height: 28, borderRadius: 14, backgroundColor: 'rgba(15,23,42,0.3)', justifyContent: 'center' },
  sheet: { marginTop: -30, borderTopLeftRadius: 30, borderTopRightRadius: 30, backgroundColor: C.page, padding: 20, paddingTop: 22, gap: 24 },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  likeRow: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', minHeight: 40, paddingHorizontal: 12, borderRadius: 20, backgroundColor: C.white, borderWidth: 1, borderColor: C.line, marginTop: 4 },
  rateRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 6, padding: 12, borderRadius: 18, backgroundColor: C.white, borderWidth: 1, borderColor: C.line },
  starBtn: { width: 34, height: 40, alignItems: 'center', justifyContent: 'center' },
  fitBox: { padding: 14, borderRadius: 20, backgroundColor: C.soft, borderWidth: 1, borderColor: C.softLine, gap: 10 },
  amber: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 9, backgroundColor: C.amberSoft },
  fitGrid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 8 },
  fitItem: { width: '50%', flexDirection: 'row', alignItems: 'center', gap: 6, paddingRight: 8 },
  facts: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  fact: { width: '31.6%', padding: 10, borderRadius: 14, backgroundColor: C.white, borderWidth: 1, borderColor: C.line, gap: 2 },
  safety: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14, borderRadius: 16, backgroundColor: C.redSoft },
  bleed: { marginHorizontal: -20 },
  hRow: { paddingHorizontal: 20, gap: 10, paddingBottom: 6 },
  hRowChips: { paddingHorizontal: 20, gap: 8 },
  todo: { width: 150, padding: 12, borderRadius: 18, backgroundColor: C.white, borderWidth: 1, borderColor: C.line, gap: 4 },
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
  bottom: { position: 'absolute', left: 16, right: 16, height: 72, borderRadius: 24 },
  bottomInner: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 8 },
  ghostBtn: { height: 54, borderRadius: 18, borderWidth: 1.5, borderColor: C.edge, alignItems: 'center', justifyContent: 'center', backgroundColor: C.white },
  primaryBtn: { height: 54, borderRadius: 18, backgroundColor: C.primary, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
});

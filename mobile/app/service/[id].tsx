import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from '../../src/Gradient';
import { router, useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { Animated, ScrollView, Share, StyleSheet, View } from 'react-native';
import MapView, { Marker } from 'react-native-maps';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { api, errorMessage } from '../../src/api';
import { useAuth } from '../../src/auth';
import { POLICY, money, needInfo } from '../../src/format';
import { Stars, TRAVELLER, ago, serviceMeta, shadowCard } from '../../src/kit';
import { defaultTime, useAddToPlan } from '../../src/plan';
import { useTrips } from '../../src/trips';
import type { TravellerType } from '../../src/types';
import { useApprox } from '../../src/currency';
import { messagePlace } from '../../src/messages';
import { PlaceInfo } from '../../src/placeinfo';
import { C, Chip, ErrorState, FadeIn, Glass, Loading, PressableScale, RoundButton, Skeleton, T, haptic, smooth, useToast } from '../../src/ui';
import { useAsync } from '../../src/useAsync';

const HERO = 260;
const FILTERS: { key: TravellerType; label: string }[] = [
  { key: '', label: 'All' },
  { key: 'family', label: 'Families' },
  { key: 'halal', label: 'Halal' },
  { key: 'solo', label: 'Solo women' },
];

export default function ServiceScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { needs } = useAuth();
  const { current } = useTrips();
  const toast = useToast();
  const approx = useApprox();
  const insets = useSafeAreaInsets();
  const scrollY = useRef(new Animated.Value(0)).current;
  const plan = useAddToPlan();

  const svc = useAsync(() => api.service(id, needs), [id, needs.join(',')]);
  const reviews = useAsync(() => api.reviews(id, 'service'), [id]);
  const [saved, setSaved] = useState<boolean | null>(null);
  const [filter, setFilter] = useState<TravellerType>('');

  if (svc.loading) return <Loading />;
  if (svc.error || !svc.data) {
    return (
      <View style={{ flex: 1, paddingTop: insets.top, backgroundColor: C.page }}>
        <View style={{ padding: 20 }}>
          <RoundButton icon="chevron-back" label="Back" onPress={() => router.back()} />
        </View>
        <ErrorState message={svc.error?.message ?? 'Service not found.'} onRetry={() => svc.reload()} />
      </View>
    );
  }
  const s = svc.data;
  const m = serviceMeta(s.kind);
  const isSaved = saved ?? s.saved;
  const from = s.extras.length ? Math.min(...s.extras.map((e) => e.price_cents)) : 0;
  const inPlan = current?.items.find((i) => i.business_id === s.id);
  const shown = (reviews.data?.items ?? []).filter((r) => !filter || r.traveller_type === filter);

  const toggleSave = async () => {
    const on = !isSaved;
    haptic.firm();
    setSaved(on);
    try {
      await api.saveBusiness(s.id, 'service', on);
      toast(on ? 'Saved' : 'Removed from saved', on ? 'ok' : 'info');
    } catch (e) {
      setSaved(!on);
      toast(errorMessage(e), 'error');
    }
  };

  const add = () =>
    plan.add({
      destination_slug: s.destination_slug ?? '',
      title: s.name,
      note: [s.tagline, s.duration_label].filter(Boolean).join(' · '),
      kind: 'service',
      at: defaultTime(s.kind),
      business_id: s.id,
    });

  return (
    <View style={{ flex: 1, backgroundColor: C.page }}>
      <Animated.ScrollView
        showsVerticalScrollIndicator={false}
        scrollEventThrottle={16}
        onScroll={Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], { useNativeDriver: true })}
        contentContainerStyle={{ paddingBottom: insets.bottom + 130 }}
      >
        <Animated.View
          style={{
            height: HERO,
            transform: [
              { translateY: scrollY.interpolate({ inputRange: [-200, 0, HERO], outputRange: [-100, 0, HERO * 0.4], extrapolate: 'clamp' }) },
              { scale: scrollY.interpolate({ inputRange: [-200, 0], outputRange: [1.5, 1], extrapolate: 'clamp' }) },
            ],
          }}
        >
          <LinearGradient colors={[m.color, '#1E3A8A']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
          <View style={styles.circle} />
          <View style={styles.heroIcon}>
            <Ionicons name={m.icon} size={42} color={C.white} />
          </View>
        </Animated.View>

        <View style={styles.sheet}>
          <FadeIn style={{ gap: 6 }}>
            <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
              <View style={[styles.tag, { backgroundColor: '#EDE9FE' }]}>
                <T size={12} weight="700" color="#6D28D9">
                  {m.label}
                </T>
              </View>
              {s.fit != null ? (
                <View style={styles.tag}>
                  <T size={12} weight="700" color={C.amberInk}>
                    {s.fit}% fit for you
                  </T>
                </View>
              ) : null}
            </View>
            <T size={26} weight="700" style={{ letterSpacing: -0.7, lineHeight: 32 }}>
              {s.name}
            </T>
            <T size={14} color={C.muted}>
              {[s.tagline, s.rating != null ? `${s.rating} · ${s.review_count} reviews` : 'New on Romoa'].filter(Boolean).join(' · ')}
            </T>
          </FadeIn>

          {s.about ? (
            <FadeIn index={1}>
              <T color="#334155" style={{ lineHeight: 22 }}>
                {s.about}
              </T>
            </FadeIn>
          ) : null}

          <FadeIn index={1}>
            <PlaceInfo s={s} />
          </FadeIn>

          <FadeIn index={2} style={styles.facts}>
            {[
              ['Length', s.duration_label || '—'],
              ['Where', s.address || '—'],
              ['Cancel', POLICY[s.cancellation].replace('Free cancellation up to ', 'Free ').replace(' before check-in', ' before')],
            ].map(([l, v]) => (
              <View key={l} style={styles.fact}>
                <T size={11} weight="600" color={C.faint}>
                  {l}
                </T>
                <T size={13} weight="700" lines={2}>
                  {v}
                </T>
              </View>
            ))}
          </FadeIn>

          <FadeIn index={3} style={{ gap: 8 }}>
            <T size={20} weight="800" style={{ letterSpacing: -0.4 }}>
              What you can book
            </T>
            {s.extras.map((e) => (
              <View key={e.id} style={styles.offer}>
                <T size={15} weight="700" style={{ flex: 1 }}>
                  {e.name}
                </T>
                <T size={15} weight="700" color={C.primary}>
                  {money(e.price_cents, s.currency)}
                </T>
              </View>
            ))}
          </FadeIn>

          {s.fit_items.length ? (
            <FadeIn index={4} style={styles.card}>
              <T size={15} weight="700">
                For what matters to you
              </T>
              {s.fit_items.map((f) => (
                <View key={f.need} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <Ionicons name={f.met ? 'checkmark-circle' : 'close-circle'} size={16} color={f.met ? C.green : '#B45309'} />
                  <T size={13} color={f.met ? C.ink : C.muted}>
                    {needInfo(f.need).label}
                  </T>
                </View>
              ))}
            </FadeIn>
          ) : null}

          <FadeIn index={5} style={{ gap: 10 }}>
            <View style={styles.between}>
              <T size={20} weight="800" style={{ letterSpacing: -0.4 }}>
                Reviews{reviews.data?.rating != null ? ` · ${reviews.data.rating} / 5` : ''}
              </T>
              <T size={13} color={C.muted}>
                {reviews.data?.count ?? 0} reviews
              </T>
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -20 }} contentContainerStyle={{ paddingHorizontal: 20, gap: 8 }}>
              {FILTERS.map((f) => (
                <Chip
                  key={f.key || 'all'}
                  small
                  label={f.label}
                  on={filter === f.key}
                  onPress={() => {
                    smooth();
                    setFilter(f.key);
                  }}
                />
              ))}
            </ScrollView>
            {reviews.loading ? <Skeleton style={{ height: 80, borderRadius: 18 }} /> : null}
            {!reviews.loading && shown.length === 0 ? (
              <T size={14} color={C.muted}>
                No reviews here yet.
              </T>
            ) : null}
            {shown.slice(0, 6).map((r) => (
              <View key={r.id} style={styles.review}>
                <View style={styles.between}>
                  <T size={13} weight="700">
                    {r.author_name}
                    <T size={12} color={C.faint}>
                      {' · '}
                      {[r.traveller_type ? TRAVELLER[r.traveller_type as keyof typeof TRAVELLER] : null, ago(r.created_at)].filter(Boolean).join(' · ')}
                    </T>
                  </T>
                  <Stars rating={r.rating} />
                </View>
                <T size={14} color="#334155" style={{ lineHeight: 20 }}>
                  {r.body}
                </T>
              </View>
            ))}
          </FadeIn>

          {s.lat != null && s.lng != null ? (
            <FadeIn index={6} style={styles.location}>
              <View style={{ height: 130 }} pointerEvents="none">
                <MapView
                  style={StyleSheet.absoluteFill}
                  liteMode
                  scrollEnabled={false}
                  zoomEnabled={false}
                  initialRegion={{ latitude: s.lat, longitude: s.lng, latitudeDelta: 0.02, longitudeDelta: 0.02 }}
                >
                  <Marker coordinate={{ latitude: s.lat, longitude: s.lng }} pinColor="#6D28D9" />
                </MapView>
              </View>
              <View style={{ flexDirection: 'row', gap: 8, padding: 12 }}>
                <PressableScale
                  outerStyle={{ flex: 1 }}
                  onPress={() => router.navigate({ pathname: '/map', params: { dest: s.destination_slug ?? '', focus: `service:${s.id}` } })}
                  style={[styles.btn, { backgroundColor: C.soft, borderColor: C.soft }]}
                >
                  <T size={14} weight="700" color={C.primary}>
                    See on map
                  </T>
                </PressableScale>
                <PressableScale outerStyle={{ flex: 1 }} onPress={() => messagePlace(s.id, (m) => toast(m, 'error'))} style={styles.btn}>
                  <T size={14} weight="700">
                    Message
                  </T>
                </PressableScale>
              </View>
            </FadeIn>
          ) : null}
        </View>
      </Animated.ScrollView>

      <View style={[styles.topBar, { top: insets.top + 8 }]}>
        <RoundButton icon="chevron-back" label="Back" light onPress={() => (router.canGoBack() ? router.back() : router.replace('/book'))} />
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <RoundButton icon="share-outline" label="Share" light onPress={() => Share.share({ message: `${s.name} — on Romoa` }).catch(() => undefined)} />
          <RoundButton icon={isSaved ? 'bookmark' : 'bookmark-outline'} label={isSaved ? 'Saved' : 'Save'} light onPress={toggleSave} />
        </View>
      </View>

      <Glass style={[styles.bottom, shadowCard, { bottom: Math.max(insets.bottom, 12) + 8 }]}>
        <View style={styles.bottomInner}>
          <View style={{ flex: 1 }}>
            <T size={20} weight="700">
              {money(from, s.currency)}{' '}
              <T size={13} color={C.muted}>
                from{approx(from, s.currency) ? ` ${approx(from, s.currency)}` : ''}
              </T>
            </T>
            <T size={12} color={C.muted} lines={1}>
              {inPlan ? `In your plan · Day ${inPlan.day + 1} at ${inPlan.at.slice(0, 5)}` : 'Pay the provider on the day'}
            </T>
          </View>
          <PressableScale
            onPress={() => messagePlace(s.id, (m) => toast(m, 'error'))}
            accessibilityRole="button"
            accessibilityLabel="Message this place"
            style={styles.msgBtn}
          >
            <Ionicons name="chatbubble-ellipses-outline" size={22} color={C.primary} />
          </PressableScale>
          <PressableScale haptic="firm" onPress={inPlan ? () => router.navigate('/profile') : add} style={[styles.primary, inPlan ? { backgroundColor: '#DCFCE7' } : null]}>
            <T size={15} weight="700" color={inPlan ? '#14532D' : C.white}>
              {inPlan ? 'See plan' : '+ Add to my plan'}
            </T>
          </PressableScale>
        </View>
      </Glass>
      {plan.sheet}
    </View>
  );
}

const styles = StyleSheet.create({
  msgBtn: { width: 50, height: 50, borderRadius: 16, borderWidth: 1.5, borderColor: C.softLine, backgroundColor: C.white, alignItems: 'center', justifyContent: 'center' },
  circle: { position: 'absolute', right: -60, top: -40, width: 220, height: 220, borderRadius: 110, backgroundColor: 'rgba(255,255,255,0.14)' },
  heroIcon: { position: 'absolute', left: 24, bottom: 48, width: 76, height: 76, borderRadius: 24, backgroundColor: 'rgba(255,255,255,0.2)', alignItems: 'center', justifyContent: 'center' },
  sheet: { marginTop: -22, borderTopLeftRadius: 26, borderTopRightRadius: 26, backgroundColor: C.page, padding: 20, paddingTop: 22, gap: 22 },
  tag: { paddingHorizontal: 9, paddingVertical: 4, borderRadius: 9, backgroundColor: C.amberSoft },
  facts: { flexDirection: 'row', gap: 8 },
  fact: { flex: 1, padding: 10, borderRadius: 14, backgroundColor: C.white, borderWidth: 1, borderColor: C.line, gap: 2 },
  offer: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 16, backgroundColor: C.white, borderWidth: 1, borderColor: C.line },
  card: { padding: 14, borderRadius: 20, backgroundColor: C.white, borderWidth: 1, borderColor: C.line, gap: 8 },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  review: { padding: 12, borderRadius: 18, backgroundColor: C.white, borderWidth: 1, borderColor: C.line, gap: 6 },
  location: { borderRadius: 20, backgroundColor: C.white, borderWidth: 1, borderColor: C.line, overflow: 'hidden' },
  btn: { height: 42, borderRadius: 12, borderWidth: 1.5, borderColor: C.edge, alignItems: 'center', justifyContent: 'center' },
  topBar: { position: 'absolute', left: 20, right: 20, flexDirection: 'row', justifyContent: 'space-between' },
  bottom: { position: 'absolute', left: 16, right: 16, height: 76, borderRadius: 24 },
  bottomInner: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, paddingLeft: 18, paddingRight: 10 },
  primary: { height: 54, paddingHorizontal: 18, borderRadius: 18, backgroundColor: C.primary, alignItems: 'center', justifyContent: 'center' },
});

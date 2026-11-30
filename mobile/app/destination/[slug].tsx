import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useLocalSearchParams } from 'expo-router';
import { useRef } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { api } from '../../src/api';
import { useAuth } from '../../src/auth';
import { StayRow } from '../../src/StayRow';
import { C, Card, Empty, ErrorState, FadeIn, H2, Loading, PressableScale, RoundButton, Scene, T } from '../../src/ui';
import { useAsync } from '../../src/useAsync';

const HERO = 380;

export default function DestinationScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const { needs } = useAuth();
  const insets = useSafeAreaInsets();
  const scrollY = useRef(new Animated.Value(0)).current;

  const place = useAsync(() => api.destination(slug), [slug]);
  const stays = useAsync(() => api.stays(slug, needs), [slug, needs.join(',')]);

  if (place.loading) return <Loading />;
  if (place.error || !place.data) {
    return (
      <View style={{ flex: 1, paddingTop: insets.top }}>
        <View style={{ padding: 20 }}>
          <RoundButton icon="chevron-back" label="Back" onPress={() => router.back()} />
        </View>
        <ErrorState message={place.error?.message ?? 'Destination not found.'} onRetry={() => place.reload()} />
      </View>
    );
  }
  const d = place.data;

  // The picture drifts slower than the page and grows when pulled down.
  const heroStyle = {
    transform: [
      { translateY: scrollY.interpolate({ inputRange: [-200, 0, HERO], outputRange: [-100, 0, HERO * 0.4], extrapolate: 'clamp' }) },
      { scale: scrollY.interpolate({ inputRange: [-200, 0], outputRange: [1.5, 1], extrapolate: 'clamp' }) },
    ],
  };

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <Animated.ScrollView
        showsVerticalScrollIndicator={false}
        scrollEventThrottle={16}
        onScroll={Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], { useNativeDriver: true })}
        contentContainerStyle={{ paddingBottom: insets.bottom + 40 }}
      >
        <Animated.View style={[{ height: HERO }, heroStyle]}>
          <Scene seed={d.slug} style={StyleSheet.absoluteFill}>
            <LinearGradient colors={['rgba(15,23,42,0.3)', 'transparent', 'transparent', 'rgba(15,23,42,0.6)']} style={StyleSheet.absoluteFill} />
          </Scene>
          <FadeIn style={styles.heroText}>
            <T size={40} weight="700" color={C.white} style={{ lineHeight: 46, letterSpacing: -0.8 }}>
              {d.name}
            </T>
            <T color="rgba(255,255,255,0.92)">{d.country}</T>
          </FadeIn>
        </Animated.View>

        <View style={styles.sheet}>
          <FadeIn index={1}>
            <View style={styles.tip}>
              <View style={styles.orb}>
                <Ionicons name="sparkles" size={16} color={C.white} />
              </View>
              <T style={{ flex: 1 }} color="#1E293B">
                {d.summary}
              </T>
            </View>
          </FadeIn>

          {d.know.length ? (
            <FadeIn index={2}>
              <Card style={styles.know}>
                {d.know.map((k) => (
                  <View key={k.label} style={styles.knowItem}>
                    <T size={12} color={C.muted}>
                      {k.label}
                    </T>
                    <T size={14} weight="600">
                      {k.value}
                    </T>
                  </View>
                ))}
                {d.emergency[0] ? (
                  <View style={styles.knowItem}>
                    <T size={12} color={C.muted}>
                      Emergency
                    </T>
                    <T size={14} weight="600">
                      {d.emergency.map((e) => e.number).join(' · ')}
                    </T>
                  </View>
                ) : null}
              </Card>
            </FadeIn>
          ) : null}

          <FadeIn index={3}>
            <PressableScale onPress={() => router.push({ pathname: '/safety', params: { place: d.slug } })} style={styles.safety}>
              <Ionicons name="shield-checkmark" size={20} color={C.red} />
              <T weight="600" style={{ flex: 1 }}>
                Safety in {d.name}
              </T>
              <Ionicons name="chevron-forward" size={18} color={C.faint} />
            </PressableScale>
          </FadeIn>

          <FadeIn index={4}>
            <H2>Stays that fit you</H2>
            {needs.length === 0 ? (
              <T size={13} color={C.muted} style={{ marginTop: 4 }}>
                Pick your needs on Home to rank stays by how well they fit you.
              </T>
            ) : null}
          </FadeIn>

          {stays.loading ? (
            <Loading />
          ) : stays.error ? (
            <ErrorState message={stays.error.message} onRetry={() => stays.reload()} />
          ) : (stays.data ?? []).length === 0 ? (
            <Empty icon="bed-outline" title="No stays yet" body={`Verified stays in ${d.name} will appear here.`} />
          ) : (
            (stays.data ?? []).map((s, i) => <StayRow key={s.id} stay={s} index={5 + i} seed={d.slug} />)
          )}
        </View>
      </Animated.ScrollView>

      <View style={[styles.topBar, { top: insets.top + 8 }]}>
        <RoundButton icon="chevron-back" label="Back" light onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  heroText: { position: 'absolute', left: 20, right: 20, bottom: 52 },
  sheet: { marginTop: -32, borderTopLeftRadius: 32, borderTopRightRadius: 32, backgroundColor: C.bg, padding: 20, gap: 16 },
  tip: { flexDirection: 'row', gap: 12, padding: 14, borderRadius: 16, backgroundColor: C.soft, borderWidth: 1, borderColor: C.softLine },
  orb: { width: 32, height: 32, borderRadius: 16, backgroundColor: C.blue, alignItems: 'center', justifyContent: 'center' },
  know: { flexDirection: 'row', flexWrap: 'wrap', padding: 16, rowGap: 14 },
  knowItem: { width: '50%', paddingRight: 10, gap: 2 },
  safety: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, borderRadius: 18, backgroundColor: C.redSoft },
  topBar: { position: 'absolute', left: 20 },
});

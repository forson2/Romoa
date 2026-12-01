import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import * as Location from 'expo-location';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Alert, Animated, Easing, Linking, Pressable, ScrollView, Share, StyleSheet, View } from 'react-native';

import { api, errorMessage } from '../src/api';
import { Button, C, Card, ErrorState, FadeIn, H1, H3, Loading, Pill, PressableScale, RoundButton, Screen, T, haptic } from '../src/ui';
import { useAsync } from '../src/useAsync';

const HOLD_MS = 3000;

/** Dial a number. Numbers like "999 or 112" offer each choice. */
function call(raw: string) {
  const numbers = raw.split(/\s*(?:or|·|,|\/)\s*/i).map((n) => n.replace(/[^\d+]/g, '')).filter(Boolean);
  const dial = (n: string) =>
    Linking.openURL(`tel:${n}`).catch(() => Alert.alert('Could not start the call', `Dial ${n} from your phone app.`));
  if (numbers.length <= 1) {
    dial(numbers[0] ?? raw);
    return;
  }
  Alert.alert('Which number?', undefined, [...numbers.map((n) => ({ text: `Call ${n}`, onPress: () => dial(n) })), { text: 'Cancel', style: 'cancel' as const }]);
}

export default function Safety() {
  const params = useLocalSearchParams<{ place?: string }>();
  const places = useAsync(() => api.destinations(), []);
  const [slug, setSlug] = useState<string | null>(params.place ?? null);
  const place = useAsync(() => (slug ? api.destination(slug) : Promise.resolve(null)), [slug]);
  const [sharing, setSharing] = useState(false);

  useEffect(() => {
    if (params.place) setSlug(params.place);
  }, [params.place]);
  useEffect(() => {
    if (!slug && places.data?.length) setSlug(places.data[0].slug);
  }, [slug, places.data]);

  // ----- press and hold SOS -----
  const progress = useRef(new Animated.Value(0)).current;
  const pulse = useRef(new Animated.Value(0)).current;
  const holding = useRef<Animated.CompositeAnimation | null>(null);
  const [isHolding, setIsHolding] = useState(false);

  useEffect(() => {
    const loop = Animated.loop(
      Animated.timing(pulse, { toValue: 1, duration: 1800, easing: Easing.out(Easing.quad), useNativeDriver: true }),
    );
    loop.start();
    return () => loop.stop();
  }, [pulse]);

  const sosDone = () => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => undefined);
    const first = place.data?.emergency[0];
    if (!first) {
      Alert.alert('No local number yet', 'Choose where you are above to see local emergency numbers.');
      return;
    }
    Alert.alert('Call for help?', `${first.label} in ${place.data?.name}: ${first.number}`, [
      { text: 'Cancel', style: 'cancel' },
      { text: `Call ${first.number}`, style: 'destructive', onPress: () => call(first.number) },
    ]);
  };

  const ticks = useRef<ReturnType<typeof setInterval> | null>(null);
  const stopTicks = () => {
    if (ticks.current) clearInterval(ticks.current);
    ticks.current = null;
  };
  useEffect(() => stopTicks, []);

  const startHold = () => {
    setIsHolding(true);
    haptic.firm();
    // A firm buzz each second, so you can feel the countdown without looking.
    stopTicks();
    ticks.current = setInterval(haptic.firm, 1000);
    progress.setValue(0);
    const anim = Animated.timing(progress, { toValue: 1, duration: HOLD_MS, easing: Easing.linear, useNativeDriver: false });
    holding.current = anim;
    anim.start(({ finished }) => {
      stopTicks();
      setIsHolding(false);
      progress.setValue(0);
      if (finished) sosDone();
    });
  };
  const endHold = () => {
    stopTicks();
    holding.current?.stop();
    holding.current = null;
  };

  const shareLocation = async () => {
    setSharing(true);
    try {
      const perm = await Location.requestForegroundPermissionsAsync();
      if (perm.status !== 'granted') {
        Alert.alert('Location is off', 'Allow location access to share where you are.', [
          { text: 'Not now', style: 'cancel' },
          { text: 'Open settings', onPress: () => Linking.openSettings() },
        ]);
        return;
      }
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
      const { latitude, longitude } = pos.coords;
      await Share.share({
        message: `This is where I am right now: https://maps.google.com/?q=${latitude.toFixed(6)},${longitude.toFixed(6)} (sent from Romoa)`,
      });
    } catch (e) {
      Alert.alert('Could not share your location', errorMessage(e));
    } finally {
      setSharing(false);
    }
  };

  return (
    <Screen background={C.page} bottomSpace={40}>
      <View style={styles.pad}>
        <FadeIn style={{ gap: 14 }}>
          <RoundButton icon="chevron-back" label="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/profile'))} />
          <H1>Safety</H1>
          <T color={C.muted} style={{ marginTop: -10 }}>
            Local help, one tap away.
          </T>
        </FadeIn>

        <FadeIn index={1}>
          {places.error ? (
            <ErrorState message={places.error.message} onRetry={() => places.reload()} />
          ) : (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.bleed} contentContainerStyle={styles.chips}>
              {(places.data ?? []).map((d) => (
                <Pill key={d.slug} label={d.name} selected={d.slug === slug} tone="red" onPress={() => setSlug(d.slug)} />
              ))}
            </ScrollView>
          )}
        </FadeIn>

        <FadeIn index={2} style={styles.sosWrap}>
          <Animated.View
            pointerEvents="none"
            style={[
              styles.ring,
              {
                opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.45, 0] }),
                transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.45] }) }],
              },
            ]}
          />
          <Pressable
            onPressIn={startHold}
            onPressOut={endHold}
            accessibilityRole="button"
            accessibilityLabel="SOS. Press and hold for 3 seconds to call for help."
            style={({ pressed }) => [styles.sos, pressed ? { transform: [{ scale: 0.94 }] } : null]}
          >
            <T size={36} weight="700" color={C.white} style={{ letterSpacing: 1, lineHeight: 42 }}>
              SOS
            </T>
          </Pressable>
          <View style={styles.holdTrack}>
            <Animated.View
              style={[styles.holdFill, { width: progress.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }) }]}
            />
          </View>
          <T size={13} color={C.muted} style={{ textAlign: 'center', maxWidth: 290 }}>
            {isHolding ? 'Keep holding…' : 'Press and hold for 3 seconds to call local emergency services.'}
          </T>
        </FadeIn>

        <FadeIn index={3}>
          <Card style={styles.list}>
            {place.loading ? (
              <Loading />
            ) : place.error ? (
              <ErrorState message={place.error.message} onRetry={() => place.reload()} />
            ) : (
              (place.data?.emergency ?? []).map((e, i, all) => (
                <View key={e.label} style={[styles.item, i < all.length - 1 ? styles.itemLine : null]}>
                  <View style={{ flex: 1 }}>
                    <T weight="700">{e.label}</T>
                    <T size={13} color={C.muted}>
                      {place.data?.name} · {e.number}
                    </T>
                  </View>
                  <PressableScale onPress={() => call(e.number)} style={styles.callBtn} accessibilityLabel={`Call ${e.label}, ${e.number}`}>
                    <Ionicons name="call" size={16} color={C.redDark} />
                    <T weight="600" color={C.redDark}>
                      Call
                    </T>
                  </PressableScale>
                </View>
              ))
            )}
          </Card>
        </FadeIn>

        <FadeIn index={4}>
          <Card style={{ padding: 18, gap: 12 }}>
            <H3>Share where you are</H3>
            <T color={C.muted}>Send your exact location to family or a friend through any messaging app.</T>
            <Button title="Share my location" icon="location" kind="dark" onPress={shareLocation} loading={sharing} />
          </Card>
        </FadeIn>

        <FadeIn index={5}>
          <T size={13} color={C.faint} style={{ textAlign: 'center' }}>
            Automatic alerts to your contacts and “I arrived safely” check-ins are coming in a later update.
          </T>
        </FadeIn>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  pad: { paddingHorizontal: 20, gap: 18 },
  bleed: { marginHorizontal: -20 },
  chips: { paddingHorizontal: 20, gap: 8 },
  sosWrap: { alignItems: 'center', gap: 14, paddingVertical: 10 },
  ring: { position: 'absolute', top: 10, width: 160, height: 160, borderRadius: 80, backgroundColor: C.red },
  sos: { width: 160, height: 160, borderRadius: 80, backgroundColor: C.red, alignItems: 'center', justifyContent: 'center', borderWidth: 10, borderColor: '#FECACA' },
  holdTrack: { width: 200, height: 6, borderRadius: 3, backgroundColor: '#FEE2E2', overflow: 'hidden' },
  holdFill: { height: 6, backgroundColor: C.red },
  list: { paddingHorizontal: 18, paddingVertical: 4 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14 },
  itemLine: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line },
  callBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 44, paddingHorizontal: 18, borderRadius: 999, backgroundColor: C.redSoft },
});

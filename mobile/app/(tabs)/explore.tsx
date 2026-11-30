import { Ionicons } from '@expo/vector-icons';
import * as Location from 'expo-location';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Linking, Pressable, StyleSheet, View } from 'react-native';

import { api, errorMessage } from '../../src/api';
import { useAuth } from '../../src/auth';
import { StayRow } from '../../src/StayRow';
import type { StayCard } from '../../src/types';
import { Button, C, Empty, ErrorState, FadeIn, H1, Loading, PressableScale, Scene, Screen, T, shadow, tap } from '../../src/ui';
import { useAsync } from '../../src/useAsync';

type Mode = 'places' | 'nearby';
type Nearby =
  | { state: 'idle' }
  | { state: 'locating' }
  | { state: 'denied' }
  | { state: 'error'; message: string }
  | { state: 'done'; stays: StayCard[] };

const KM_OPTIONS = [5, 15, 50];

export default function Explore() {
  const params = useLocalSearchParams<{ mode?: string }>();
  const { needs } = useAuth();
  const [mode, setMode] = useState<Mode>(params.mode === 'nearby' ? 'nearby' : 'places');
  const [km, setKm] = useState(15);
  const [nearby, setNearby] = useState<Nearby>({ state: 'idle' });
  const slide = useRef(new Animated.Value(mode === 'nearby' ? 1 : 0)).current;
  const [segWidth, setSegWidth] = useState(0);

  const places = useAsync(() => api.destinations(), []);

  useEffect(() => {
    if (params.mode === 'nearby') setMode('nearby');
  }, [params.mode]);

  useEffect(() => {
    Animated.spring(slide, { toValue: mode === 'nearby' ? 1 : 0, useNativeDriver: true, speed: 18, bounciness: 6 }).start();
  }, [mode, slide]);

  const findNearby = useCallback(async () => {
    setNearby({ state: 'locating' });
    try {
      const perm = await Location.requestForegroundPermissionsAsync();
      if (perm.status !== 'granted') {
        setNearby({ state: 'denied' });
        return;
      }
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      const stays = await api.nearby(pos.coords.latitude, pos.coords.longitude, km, needs);
      setNearby({ state: 'done', stays });
    } catch (e) {
      setNearby({ state: 'error', message: errorMessage(e) });
    }
  }, [km, needs]);

  useEffect(() => {
    if (mode === 'nearby') findNearby();
  }, [mode, findNearby]);

  const half = segWidth > 0 ? (segWidth - 8) / 2 : 0;

  return (
    <Screen refreshing={places.refreshing} onRefresh={mode === 'places' ? () => places.reload(true) : findNearby}>
      <View style={styles.pad}>
        <FadeIn>
          <H1>Explore</H1>
          <T color={C.muted} style={{ marginTop: 4 }}>
            Find a place, or stays close to where you are.
          </T>
        </FadeIn>

        <FadeIn index={1}>
          <View style={styles.seg} onLayout={(e) => setSegWidth(e.nativeEvent.layout.width)} accessibilityRole="tablist">
            {half > 0 ? (
              <Animated.View
                style={[styles.segThumb, { width: half, transform: [{ translateX: Animated.multiply(slide, half) }] }]}
              />
            ) : null}
            {(['places', 'nearby'] as Mode[]).map((m) => (
              <Pressable
                key={m}
                style={styles.segItem}
                accessibilityRole="tab"
                accessibilityState={{ selected: mode === m }}
                onPress={() => {
                  tap();
                  setMode(m);
                }}
              >
                <T weight="600" color={mode === m ? C.white : C.body}>
                  {m === 'places' ? 'Destinations' : 'Near me'}
                </T>
              </Pressable>
            ))}
          </View>
        </FadeIn>

        {mode === 'places' ? (
          places.loading ? (
            <Loading />
          ) : places.error ? (
            <ErrorState message={places.error.message} onRetry={() => places.reload()} />
          ) : (
            (places.data ?? []).map((d, i) => (
              <FadeIn key={d.slug} index={2 + i}>
                <PressableScale onPress={() => router.push(`/destination/${d.slug}`)} style={[styles.place, shadow]}>
                  <Scene seed={d.slug} style={styles.placePic} />
                  <View style={{ flex: 1, gap: 2 }}>
                    <T size={18} weight="700">
                      {d.name}
                    </T>
                    <T size={13} color={C.muted}>
                      {d.country}
                    </T>
                    <T size={13} color={C.body} lines={2}>
                      {d.summary}
                    </T>
                  </View>
                  <Ionicons name="chevron-forward" size={20} color={C.faint} />
                </PressableScale>
              </FadeIn>
            ))
          )
        ) : (
          <>
            <View style={styles.kmRow}>
              <T size={13} color={C.muted}>
                Within
              </T>
              {KM_OPTIONS.map((k) => (
                <PressableScale
                  key={k}
                  onPress={() => setKm(k)}
                  accessibilityState={{ selected: km === k }}
                  style={[styles.km, km === k ? styles.kmOn : null]}
                >
                  <T size={13} weight="600" color={km === k ? C.white : C.body}>
                    {k} km
                  </T>
                </PressableScale>
              ))}
            </View>
            {nearby.state === 'locating' || nearby.state === 'idle' ? (
              <Loading label="Finding stays near you" />
            ) : nearby.state === 'denied' ? (
              <Empty
                icon="location-outline"
                title="Location is off"
                body="Allow location access to see stays near you. Romoa only uses it while you search."
                action={<Button title="Open settings" kind="ghost" onPress={() => Linking.openSettings()} />}
              />
            ) : nearby.state === 'error' ? (
              <ErrorState message={nearby.message} onRetry={findNearby} />
            ) : nearby.stays.length === 0 ? (
              <Empty
                icon="bed-outline"
                title="No stays nearby yet"
                body={`Romoa has no verified stays within ${km} km of you. Try a wider distance or pick a destination.`}
                action={km < 50 ? <Button title="Search 50 km" kind="ghost" onPress={() => setKm(50)} /> : undefined}
              />
            ) : (
              nearby.stays.map((s, i) => <StayRow key={s.id} stay={s} index={i} />)
            )}
          </>
        )}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  pad: { paddingHorizontal: 20, gap: 14 },
  seg: { flexDirection: 'row', backgroundColor: '#F1F5F9', borderRadius: 999, padding: 4, marginTop: 4 },
  segThumb: { position: 'absolute', left: 4, top: 4, bottom: 4, borderRadius: 999, backgroundColor: C.blue },
  segItem: { flex: 1, height: 44, alignItems: 'center', justifyContent: 'center' },
  place: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 12, borderRadius: 20, backgroundColor: C.white },
  placePic: { width: 76, height: 76, borderRadius: 16 },
  kmRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  km: { height: 36, paddingHorizontal: 14, borderRadius: 999, borderWidth: 1, borderColor: C.line, backgroundColor: C.white, justifyContent: 'center' },
  kmOn: { backgroundColor: C.blue, borderColor: C.blue },
});

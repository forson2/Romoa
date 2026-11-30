import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { KIND, money } from './format';
import type { StayCard } from './types';
import { C, FadeIn, FitBadge, PressableScale, Scene, T, shadow } from './ui';

/** One stay in a list: picture, name, fit score, price. */
export function StayRow({ stay, index, seed }: { stay: StayCard; index: number; seed?: string }) {
  return (
    <FadeIn index={index}>
      <PressableScale
        onPress={() => router.push(`/stay/${stay.id}`)}
        accessibilityLabel={`${stay.name}, from ${money(stay.from_price_cents, stay.currency)} a night`}
        style={[styles.card, shadow]}
      >
        <Scene uri={stay.photo_url} seed={seed ?? stay.name} style={styles.thumb} />
        <View style={styles.text}>
          <T size={17} weight="700" lines={1}>
            {stay.name}
          </T>
          <T size={13} color={C.muted} lines={1}>
            {KIND[stay.kind] ?? stay.kind} · {stay.address}
            {stay.distance_km != null ? ` · ${stay.distance_km.toFixed(1)} km` : ''}
          </T>
          <FitBadge fit={stay.fit} />
          <T weight="600">
            {money(stay.from_price_cents, stay.currency)}{' '}
            <T size={13} color={C.muted}>
              / night
            </T>
          </T>
        </View>
      </PressableScale>
    </FadeIn>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 12, borderRadius: 20, backgroundColor: C.white },
  thumb: { width: 88, height: 88, borderRadius: 16 },
  text: { flex: 1, gap: 4 },
});

import { Ionicons } from '@expo/vector-icons';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { Tabs, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Animated, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { C, Glass, type IconName, T, haptic } from '../../src/ui';

const TABS: Record<string, { label: string; icon: IconName; iconOn: IconName }> = {
  index: { label: 'Home', icon: 'home-outline', iconOn: 'home' },
  explore: { label: 'Explore', icon: 'compass-outline', iconOn: 'compass' },
  map: { label: 'Map', icon: 'map-outline', iconOn: 'map' },
  book: { label: 'Book', icon: 'bag-handle-outline', iconOn: 'bag-handle' },
  profile: { label: 'Profile', icon: 'person-outline', iconOn: 'person' },
};

/** The icon lifts and pops a little when its tab is chosen. */
function TabIcon({ focused, name, color }: { focused: boolean; name: IconName; color: string }) {
  const v = useRef(new Animated.Value(focused ? 1 : 0)).current;
  useEffect(() => {
    Animated.spring(v, { toValue: focused ? 1 : 0, useNativeDriver: true, speed: 16, bounciness: 12 }).start();
  }, [focused, v]);
  return (
    <Animated.View
      style={{
        transform: [
          { translateY: v.interpolate({ inputRange: [0, 1], outputRange: [0, -1.5] }) },
          { scale: v.interpolate({ inputRange: [0, 1], outputRange: [1, 1.12] }) },
        ],
      }}
    >
      <Ionicons name={name} size={22} color={color} />
    </Animated.View>
  );
}

function GlassTabBar({ state, navigation }: BottomTabBarProps) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [width, setWidth] = useState(0);
  const x = useRef(new Animated.Value(state.index)).current;
  const count = state.routes.length;

  useEffect(() => {
    Animated.spring(x, { toValue: state.index, useNativeDriver: true, speed: 18, bounciness: 6 }).start();
  }, [state.index, x]);

  const slot = width > 0 ? (width - 12) / count : 0;

  return (
    <Glass intensity={70} style={[styles.bar, { bottom: Math.max(insets.bottom, 12) + 8 }]}>
      <View style={styles.inner} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
        {slot > 0 ? (
          <Animated.View
            style={[
              styles.indicator,
              { width: slot, transform: [{ translateX: Animated.multiply(x, slot) }] },
            ]}
          />
        ) : null}
        {state.routes.map((route, i) => {
          const meta = TABS[route.name] ?? { label: route.name, icon: 'ellipse-outline', iconOn: 'ellipse' };
          const focused = state.index === i;
          const color = focused ? C.primary : '#64748B';
          return (
            <Pressable
              key={route.key}
              accessibilityRole="tab"
              accessibilityState={{ selected: focused }}
              accessibilityLabel={meta.label}
              style={styles.item}
              onPress={() => {
                if (focused) return;
                // Some Expo Router versions don't pass `navigation` to a custom tab bar, so use the router.
                const event = navigation?.emit?.({ type: 'tabPress', target: route.key, canPreventDefault: true });
                if (event?.defaultPrevented) return;
                haptic.select();
                router.navigate(route.name === 'index' ? '/' : `/${route.name}`);
              }}
            >
              <TabIcon focused={focused} name={focused ? meta.iconOn : meta.icon} color={color} />
              <T size={11} weight="700" color={color}>
                {meta.label}
              </T>
            </Pressable>
          );
        })}
      </View>
    </Glass>
  );
}

export default function TabLayout() {
  return (
    <Tabs screenOptions={{ headerShown: false, animation: 'shift' }} tabBar={(props) => <GlassTabBar {...props} />}>
      <Tabs.Screen name="index" />
      <Tabs.Screen name="explore" />
      <Tabs.Screen name="map" />
      <Tabs.Screen name="book" />
      <Tabs.Screen name="profile" />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  bar: { position: 'absolute', left: 16, right: 16, height: 72, borderRadius: 26, borderWidth: 1, borderColor: C.line },
  inner: { flex: 1, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 6 },
  indicator: { position: 'absolute', left: 6, top: 6, bottom: 6, borderRadius: 20, backgroundColor: C.soft },
  item: { flex: 1, height: '100%', alignItems: 'center', justifyContent: 'center', gap: 3 },
});

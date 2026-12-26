import { Ionicons } from '@expo/vector-icons';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { H } from './host';
import type { TabMeta } from './tabbar';
import { T, haptic } from './ui';

/** Romoa Host's own tab bar: flat white, a hairline on top, teal for the open tab, amber counts. */
export function HostTabBar({ state, tabs, badges, pressActive }: BottomTabBarProps & { tabs: Record<string, TabMeta>; badges?: Record<string, number>; /** On pages above the tabs, the lit tab goes back to it. */ pressActive?: boolean }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const routes = state.routes.filter((r) => tabs[r.name]);
  const current = state.routes[state.index]?.name;
  return (
    <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, 12) + 4 }]}>
      {routes.map((route) => {
        const meta = tabs[route.name];
        const focused = current === route.name;
        const color = focused ? H.primary : '#7A808C';
        const n = badges?.[route.name] ?? 0;
        return (
          <Pressable
            key={route.key}
            accessibilityRole="tab"
            accessibilityState={{ selected: focused }}
            accessibilityLabel={n ? `${meta.label}, ${n} new` : meta.label}
            style={styles.item}
            onPress={() => {
              if (focused && !pressActive) return;
              haptic.select();
              router.navigate((route.name === 'index' ? '/business' : `/business/${route.name}`) as never);
            }}
          >
            <View>
              <Ionicons name={focused ? meta.iconOn : meta.icon} size={22} color={color} />
              {n ? (
                <View style={styles.badge}>
                  <T size={10} weight="700" color="#FFFFFF" style={{ lineHeight: 13 }}>
                    {n > 9 ? '9+' : String(n)}
                  </T>
                </View>
              ) : null}
            </View>
            <T size={11} weight={focused ? '700' : '500'} color={color}>
              {meta.label}
            </T>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { position: 'absolute', left: 0, right: 0, bottom: 0, flexDirection: 'row', paddingTop: 8, paddingHorizontal: 8, backgroundColor: 'rgba(255,255,255,0.97)', borderTopWidth: 1, borderTopColor: H.line },
  item: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 3, minHeight: 50 },
  badge: { position: 'absolute', top: -4, left: 14, minWidth: 16, height: 16, paddingHorizontal: 4, borderRadius: 8, backgroundColor: '#C86A12', alignItems: 'center', justifyContent: 'center' },
});

import { Tabs } from 'expo-router';

import { GlassTabBar, type TabMeta } from '../../src/tabbar';

const TABS: Record<string, TabMeta> = {
  index: { label: 'Home', icon: 'home-outline', iconOn: 'home' },
  explore: { label: 'Explore', icon: 'compass-outline', iconOn: 'compass' },
  map: { label: 'Map', icon: 'map-outline', iconOn: 'map' },
  book: { label: 'Book', icon: 'bag-handle-outline', iconOn: 'bag-handle' },
  profile: { label: 'Profile', icon: 'person-outline', iconOn: 'person' },
};

export default function TabLayout() {
  return (
    <Tabs screenOptions={{ headerShown: false, animation: 'shift' }} tabBar={(props) => <GlassTabBar {...props} tabs={TABS} />}>
      <Tabs.Screen name="index" />
      <Tabs.Screen name="explore" />
      <Tabs.Screen name="map" />
      <Tabs.Screen name="book" />
      <Tabs.Screen name="profile" />
    </Tabs>
  );
}

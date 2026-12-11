import { Tabs } from 'expo-router';

import { AdminProvider, useAdminCounts } from '../../src/admin';
import { GlassTabBar, type TabMeta } from '../../src/tabbar';

const TABS: Record<string, TabMeta> = {
  index: { label: 'Overview', icon: 'speedometer-outline', iconOn: 'speedometer' },
  businesses: { label: 'Businesses', icon: 'storefront-outline', iconOn: 'storefront' },
  reports: { label: 'Reports', icon: 'flag-outline', iconOn: 'flag' },
  bookings: { label: 'Bookings', icon: 'receipt-outline', iconOn: 'receipt' },
  more: { label: 'More', icon: 'ellipsis-horizontal-circle-outline', iconOn: 'ellipsis-horizontal-circle' },
};

function AdminTabs() {
  const { waiting, reports } = useAdminCounts();
  return (
    <Tabs
      screenOptions={{ headerShown: false, animation: 'shift' }}
      tabBar={(props) => <GlassTabBar {...props} tabs={TABS} base="/admin" badges={{ businesses: waiting, reports }} />}
    >
      <Tabs.Screen name="index" />
      <Tabs.Screen name="businesses" />
      <Tabs.Screen name="reports" />
      <Tabs.Screen name="bookings" />
      <Tabs.Screen name="more" />
    </Tabs>
  );
}

export default function AdminLayout() {
  return (
    <AdminProvider>
      <AdminTabs />
    </AdminProvider>
  );
}

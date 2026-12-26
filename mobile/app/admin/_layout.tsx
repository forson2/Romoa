import { Tabs } from 'expo-router';

import { type AdminTab, AdminProvider, AdminTabBar, useAdminCounts } from '../../src/admin';

const TABS: Record<string, AdminTab> = {
  index: { label: 'Today', icon: 'home-outline', iconOn: 'home' },
  queue: { label: 'Queue', icon: 'layers-outline', iconOn: 'layers' },
  money: { label: 'Money', icon: 'wallet-outline', iconOn: 'wallet' },
  search: { label: 'Search', icon: 'search-outline', iconOn: 'search' },
  more: { label: 'More', icon: 'ellipsis-horizontal-circle-outline', iconOn: 'ellipsis-horizontal-circle' },
};

// Screens that are not tabs light up the tab they belong to.
const PARENT: Record<string, string> = {
  disputes: 'queue',
  businesses: 'queue',
  help: 'queue',
  reports: 'queue',
  activity: 'index',
  bookings: 'search',
  people: 'search',
  health: 'more',
  analytics: 'more',
  alerts: 'more',
  broadcast: 'more',
  destinations: 'more',
};

function AdminTabs() {
  const { waiting, reports, disputes, help } = useAdminCounts();
  return (
    <Tabs
      screenOptions={{ headerShown: false, animation: 'shift' }}
      tabBar={(props) => (
        <AdminTabBar {...props} tabs={TABS} parent={PARENT} badges={{ queue: disputes + waiting + help + reports }} />
      )}
    >
      <Tabs.Screen name="index" />
      <Tabs.Screen name="queue" />
      <Tabs.Screen name="money" />
      <Tabs.Screen name="search" />
      <Tabs.Screen name="more" />
      <Tabs.Screen name="disputes" />
      <Tabs.Screen name="businesses" />
      <Tabs.Screen name="help" />
      <Tabs.Screen name="activity" />
      <Tabs.Screen name="health" />
      <Tabs.Screen name="reports" />
      <Tabs.Screen name="bookings" />
      <Tabs.Screen name="people" />
      <Tabs.Screen name="analytics" />
      <Tabs.Screen name="alerts" />
      <Tabs.Screen name="broadcast" />
      <Tabs.Screen name="destinations" />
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

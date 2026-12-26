import { Tabs } from 'expo-router';

import { BizProvider, useBiz } from '../../src/business';
import { HostTabBar } from '../../src/HostTabBar';
import { FontFamily } from '../../src/fonts';
import { HOST_TABS, STAFF_TABS } from '../../src/hostTabList';

function BizTabs() {
  const { me, counts } = useBiz();
  const owner = me?.is_owner ?? true;
  const tabs = owner ? HOST_TABS : STAFF_TABS;
  return (
    <Tabs screenOptions={{ headerShown: false, animation: 'shift' }} tabBar={(props) => <HostTabBar {...props} tabs={tabs} badges={{ inbox: counts.messages, bookings: counts.bookings }} />}>
      <Tabs.Screen name="index" />
      <Tabs.Screen name="analytics" options={owner ? undefined : { href: null }} />
      <Tabs.Screen name="bookings" />
      <Tabs.Screen name="inbox" />
      <Tabs.Screen name="menu" />
      <Tabs.Screen name="listings" options={{ href: null }} />
      <Tabs.Screen name="earnings" options={{ href: null }} />
      <Tabs.Screen name="reviews" options={{ href: null }} />
    </Tabs>
  );
}

export default function BusinessLayout() {
  return (
    <FontFamily.Provider value="dm">
      <BizProvider>
        <BizTabs />
      </BizProvider>
    </FontFamily.Provider>
  );
}

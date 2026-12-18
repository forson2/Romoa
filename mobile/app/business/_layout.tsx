import { Tabs } from 'expo-router';

import { BizProvider, useBiz } from '../../src/business';
import { GlassTabBar, type TabMeta } from '../../src/tabbar';

const ALL: Record<string, TabMeta> = {
  index: { label: 'Dashboard', icon: 'grid-outline', iconOn: 'grid' },
  listings: { label: 'Listings', icon: 'business-outline', iconOn: 'business' },
  bookings: { label: 'Bookings', icon: 'calendar-outline', iconOn: 'calendar' },
  inbox: { label: 'Inbox', icon: 'chatbubbles-outline', iconOn: 'chatbubbles' },
  earnings: { label: 'Money', icon: 'wallet-outline', iconOn: 'wallet' },
};
// Staff work the bookings and messages; listings and money stay with the owner.
const STAFF: Record<string, TabMeta> = { index: ALL.index, bookings: ALL.bookings, inbox: ALL.inbox };

function BizTabs() {
  const { me, counts } = useBiz();
  const owner = me?.is_owner ?? true;
  const tabs = owner ? ALL : STAFF;
  return (
    <Tabs screenOptions={{ headerShown: false, animation: 'shift' }} tabBar={(props) => <GlassTabBar {...props} tabs={tabs} base="/business" badges={{ inbox: counts.messages, bookings: counts.bookings }} />}>
      <Tabs.Screen name="index" />
      <Tabs.Screen name="listings" options={owner ? undefined : { href: null }} />
      <Tabs.Screen name="bookings" />
      <Tabs.Screen name="inbox" />
      <Tabs.Screen name="earnings" options={owner ? undefined : { href: null }} />
    </Tabs>
  );
}

export default function BusinessLayout() {
  return (
    <BizProvider>
      <BizTabs />
    </BizProvider>
  );
}

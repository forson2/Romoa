/** The Host tab bar on pages that open on top of the tabs, so the five tabs are always one tap away. */
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';

import { useBiz } from './business';
import { HostTabBar } from './HostTabBar';
import { HOST_TABS, STAFF_TABS } from './hostTabList';

export function HostTabs({ active }: { active: 'index' | 'analytics' | 'bookings' | 'inbox' | 'menu' }) {
  const { me, counts } = useBiz();
  const tabs = (me?.is_owner ?? true) ? HOST_TABS : STAFF_TABS;
  const routes = Object.keys(tabs).map((name) => ({ key: name, name }));
  const state = { routes, index: Math.max(0, routes.findIndex((r) => r.name === active)) } as unknown as BottomTabBarProps['state'];
  return <HostTabBar {...({ state } as BottomTabBarProps)} tabs={tabs} badges={{ inbox: counts.messages, bookings: counts.bookings }} pressActive />;
}

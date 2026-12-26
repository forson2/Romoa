import type { TabMeta } from './tabbar';

// Romoa Host: Today, Analytics, Bookings, Inbox and Menu. Rooms and Money open from Today's tools or the Menu.
export const HOST_TABS: Record<string, TabMeta> = {
  index: { label: 'Today', icon: 'sunny-outline', iconOn: 'sunny' },
  analytics: { label: 'Analytics', icon: 'stats-chart-outline', iconOn: 'stats-chart' },
  bookings: { label: 'Bookings', icon: 'calendar-outline', iconOn: 'calendar' },
  inbox: { label: 'Inbox', icon: 'chatbubbles-outline', iconOn: 'chatbubbles' },
  menu: { label: 'Menu', icon: 'menu-outline', iconOn: 'menu' },
};
// Staff run the day: no money or analytics.
export const STAFF_TABS: Record<string, TabMeta> = { index: HOST_TABS.index, bookings: HOST_TABS.bookings, inbox: HOST_TABS.inbox, menu: HOST_TABS.menu };

// Small pieces shared by Explore, Map, Book and Profile.
import { Ionicons } from '@expo/vector-icons';
import { Platform, StyleSheet, View, type ViewStyle } from 'react-native';

import { parseDate, shortDate } from './format';
import type { BusinessKind, Interest, PlaceKind, TravellerType } from './types';
import { C, type IconName, PressableScale, T } from './ui';

export const shadowSoft = Platform.select<ViewStyle>({
  ios: { shadowColor: C.primary, shadowOpacity: 0.08, shadowRadius: 10, shadowOffset: { width: 0, height: 8 } },
  default: { elevation: 2 },
}) as ViewStyle;
export const shadowCard = Platform.select<ViewStyle>({
  ios: { shadowColor: C.ink, shadowOpacity: 0.14, shadowRadius: 14, shadowOffset: { width: 0, height: 14 } },
  default: { elevation: 6 },
}) as ViewStyle;
export const shadowBlue = Platform.select<ViewStyle>({
  ios: { shadowColor: C.primary, shadowOpacity: 0.28, shadowRadius: 16, shadowOffset: { width: 0, height: 16 } },
  default: { elevation: 8 },
}) as ViewStyle;

/** Gradients for destination cards, in trending order. */
export const GRADIENTS: [string, string, string][] = [
  ['#7DD3FC', '#0EA5E9', '#1D4ED8'],
  ['#99F6E4', '#14B8A6', '#0F766E'],
  ['#FBCFE8', '#F472B6', '#9D174D'],
  ['#FDE68A', '#F59E0B', '#B45309'],
];

export const DEST_GRADIENT: Record<string, [string, string, string]> = {
  mombasa: GRADIENTS[0],
  zanzibar: GRADIENTS[1],
  kyoto: GRADIENTS[2],
  lisbon: GRADIENTS[3],
};
/** A destination's own colours, or a stable pick for anything else (a stay's name, say). */
export function gradientFor(key: string, i?: number): [string, string, string] {
  if (DEST_GRADIENT[key]) return DEST_GRADIENT[key];
  let h = 0;
  for (const ch of key) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return GRADIENTS[(i ?? h) % GRADIENTS.length];
}

export const INTEREST: Record<Interest, { label: string; sub: string; icon: IconName; tile: string; ink: string }> = {
  beach: { label: 'Beaches', sub: 'Sand, sea and calm water', icon: 'sunny-outline', tile: '#E0F2FE', ink: '#0369A1' },
  nature: { label: 'Nature & safari', sub: 'Parks and wildlife', icon: 'leaf-outline', tile: '#DCFCE7', ink: '#15803D' },
  culture: { label: 'Culture & history', sub: 'Old towns, temples', icon: 'library-outline', tile: '#FEF3C7', ink: '#92400E' },
  spa: { label: 'Spa & wellness', sub: 'Calm and quiet', icon: 'flower-outline', tile: '#FCE7F3', ink: '#9D174D' },
  adventure: { label: 'Adventure', sub: 'Dives, hikes, dhows', icon: 'boat-outline', tile: '#EDE9FE', ink: '#6D28D9' },
  night: { label: 'Nightlife', sub: 'Music and late food', icon: 'moon-outline', tile: '#E0E7FF', ink: '#3730A3' },
};

/** Colours and icons for things on the map and in plans. */
export const SPOT = {
  stay: { label: 'Stays', color: '#1D4ED8', icon: 'bed' as IconName },
  photo: { label: 'Photo spots', color: '#D97706', icon: 'camera' as IconName },
  quiet: { label: 'Quiet spaces', color: '#15803D', icon: 'moon' as IconName },
  todo: { label: 'Things to do', color: '#0E7490', icon: 'compass' as IconName },
  service: { label: 'Services', color: '#6D28D9', icon: 'sparkles' as IconName },
  own: { label: 'Your plans', color: '#0F172A', icon: 'create' as IconName },
};
export type SpotKind = keyof typeof SPOT;
export const placeSpot = (k: PlaceKind): SpotKind => k;

export const SERVICE: Partial<Record<BusinessKind, { label: string; plural: string; color: string; icon: IconName }>> = {
  spa: { label: 'Massage & spa', plural: 'Massage & spa', color: '#6D28D9', icon: 'flower' },
  beauty: { label: 'Beauty & hair', plural: 'Beauty & hair', color: '#DB2777', icon: 'cut' },
  photographer: { label: 'Photographer', plural: 'Photographers', color: '#D97706', icon: 'camera' },
  driver: { label: 'Driver', plural: 'Drivers', color: '#15803D', icon: 'car' },
  guide: { label: 'Guide & trips', plural: 'Guides & trips', color: '#1D4ED8', icon: 'compass' },
  chef: { label: 'Private chef', plural: 'Chefs', color: '#B91C1C', icon: 'restaurant' },
};
export const serviceMeta = (k: BusinessKind) => SERVICE[k] ?? { label: 'Service', plural: 'Services', color: '#6D28D9', icon: 'sparkles' as IconName };

export const TRAVELLER: Record<Exclude<TravellerType, ''>, string> = {
  family: 'Family',
  halal: 'Halal',
  solo: 'Solo woman',
  couple: 'Couple',
  friends: 'Friends',
  access: 'Step-free',
};

export function daysUntil(iso: string): number {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.round((parseDate(iso).getTime() - today.getTime()) / 86_400_000);
}

/** "14–17 Dec", or "30 Dec – 2 Jan" across months. */
export function dateRange(a: string, b: string): string {
  const [x, y] = [shortDate(a).split(' '), shortDate(b).split(' ')];
  return x[2] === y[2] ? `${x[1]}–${y[1]} ${y[2]}` : `${x[1]} ${x[2]} – ${y[1]} ${y[2]}`;
}

/** "3 days ago", "today". */
export function ago(iso: string): string {
  const days = Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000);
  if (days <= 0) return 'today';
  if (days === 1) return 'yesterday';
  if (days < 30) return `${days} days ago`;
  const months = Math.floor(days / 30);
  return months === 1 ? 'a month ago' : `${months} months ago`;
}

export const km = (d: number | null | undefined) => (d == null ? '' : d < 1 ? `${Math.round(d * 1000)} m` : `${d.toFixed(1)} km`);

/** Straight-line distance in km. */
export function haversine(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const r = (x: number) => (x * Math.PI) / 180;
  const dLat = r(b.lat - a.lat);
  const dLng = r(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(h));
}

export const countLabel = (n: number) => (n >= 1000 ? `${(n / 1000).toFixed(n >= 10000 ? 0 : 1)}k` : String(n));

export function Stars({ rating, size = 12 }: { rating: number; size?: number }) {
  const full = Math.round(rating);
  return (
    <View accessible accessibilityLabel={`${rating} out of 5`}>
      <T size={size} weight="700" color="#B45309">
        {'★'.repeat(full)}
        {'☆'.repeat(Math.max(0, 5 - full))}
      </T>
    </View>
  );
}

export function SectionHead({
  title,
  sub,
  action,
  onAction,
  icon,
  pad = 24,
}: {
  title: string;
  sub?: string;
  action?: string;
  onAction?: () => void;
  icon?: IconName;
  pad?: number;
}) {
  return (
    <View style={[styles.between, { paddingHorizontal: pad, alignItems: sub ? 'flex-end' : 'center' }]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
        {icon ? (
          <View style={styles.headIcon}>
            <Ionicons name={icon} size={16} color="#EA580C" />
          </View>
        ) : null}
        <View style={{ gap: 2, flex: 1 }}>
          <T size={19} weight="700" style={{ letterSpacing: -0.3 }}>
            {title}
          </T>
          {sub ? (
            <T size={13} color={C.muted}>
              {sub}
            </T>
          ) : null}
        </View>
      </View>
      {action ? (
        <PressableScale onPress={onAction} accessibilityRole="link" style={{ minHeight: 32, justifyContent: 'center' }}>
          <T size={14} weight="700" color={C.primary}>
            {action}
          </T>
        </PressableScale>
      ) : null}
    </View>
  );
}

/** A coloured round icon, e.g. for a service or a place. */
export function IconTile({ icon, color, size = 44, radius = 14 }: { icon: IconName; color: string; size?: number; radius?: number }) {
  return (
    <View style={{ width: size, height: size, borderRadius: radius, backgroundColor: color, alignItems: 'center', justifyContent: 'center' }}>
      <Ionicons name={icon} size={Math.round(size * 0.45)} color={C.white} />
    </View>
  );
}

/** A small rounded label, e.g. "100 fit" or "Kids · Halal". */
export function Tag({ label, bg = C.amberSoft, ink = C.amberInk }: { label: string; bg?: string; ink?: string }) {
  return (
    <View style={[styles.tag, { backgroundColor: bg }]}>
      <T size={12} weight="700" color={ink}>
        {label}
      </T>
    </View>
  );
}

const styles = StyleSheet.create({
  between: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  headIcon: { width: 28, height: 28, borderRadius: 10, backgroundColor: '#FFEDD5', alignItems: 'center', justifyContent: 'center' },
  tag: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 9, alignSelf: 'flex-start' },
});

/** "Coming soon · opens 1 Feb" for a destination that isn't open yet, otherwise null. */
export function soonLabel(d: { status?: 'soon' | 'live'; opens_on?: string | null }): string | null {
  if (d.status !== 'soon') return null;
  if (!d.opens_on) return 'Coming soon';
  const when = new Date(`${d.opens_on}T00:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  return `Coming soon · opens ${when}`;
}

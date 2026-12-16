// The admin section's look ("Ocean blue"): bright blue, white cards, soft blue icon tiles, round blue buttons,
// and a white tab bar with icons and labels. Also the waiting counts for the tab badges and small helpers.
import { Ionicons } from '@expo/vector-icons';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { router, useRouter } from 'expo-router';
import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  type StyleProp,
  StyleSheet,
  TextInput,
  type TextInputProps,
  View,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { api } from './api';
import { useAuth } from './auth';
import { type IconName, PressableScale, T, haptic } from './ui';

export const O = {
  bg: '#F2F6FD',
  ink: '#0F172A',
  muted: '#5B6576',
  faint: '#7A8599',
  fill: '#F1F5FC',
  soft: '#E7EDF7',
  line: '#E7EDF7',
  blue: '#1769F2',
  blueDark: '#0F4FC2',
  blueBg: '#E8F0FE',
  blueLine: '#B9CBEA',
  green: '#15803D',
  greenBg: '#DCFCE7',
  amber: '#B45309',
  amberBg: '#FEF3C7',
  red: '#CC2F25',
  redBg: '#FDE7E5',
  grey: '#5B6576',
  greyBg: '#EEF2F8',
  white: '#FFFFFF',
};

export type Tone = 'red' | 'amber' | 'green' | 'blue' | 'grey';
export const TONE: Record<Tone, [string, string]> = {
  red: [O.red, O.redBg],
  amber: [O.amber, O.amberBg],
  green: [O.green, O.greenBg],
  blue: [O.blue, O.blueBg],
  grey: [O.grey, O.greyBg],
};

export const oShadow: ViewStyle = Platform.select<ViewStyle>({
  ios: { shadowColor: '#1769F2', shadowOpacity: 0.08, shadowRadius: 16, shadowOffset: { width: 0, height: 6 } },
  default: { elevation: 2 },
}) as ViewStyle;

export const blueShadow: ViewStyle = Platform.select<ViewStyle>({
  ios: { shadowColor: '#1769F2', shadowOpacity: 0.3, shadowRadius: 14, shadowOffset: { width: 0, height: 8 } },
  default: { elevation: 5 },
}) as ViewStyle;

// ---------- waiting counts ----------
interface Counts {
  waiting: number;
  reports: number;
  disputes: number;
  help: number;
  refresh: () => void;
}

const CountsContext = createContext<Counts>({ waiting: 0, reports: 0, disputes: 0, help: 0, refresh: () => undefined });
export const useAdminCounts = () => useContext(CountsContext);

export function AdminProvider({ children }: { children: ReactNode }) {
  const [c, setC] = useState({ waiting: 0, reports: 0, disputes: 0, help: 0 });
  const refresh = useCallback(() => {
    api.admin
      .today()
      .then((t) => setC({ waiting: t.waiting, reports: t.reports, disputes: t.disputes, help: t.help_open }))
      .catch(() => undefined);
  }, []);
  useEffect(() => {
    refresh();
    const t = setInterval(refresh, 60_000);
    return () => clearInterval(t);
  }, [refresh]);
  const value = useMemo(() => ({ ...c, refresh }), [c, refresh]);
  return <CountsContext.Provider value={value}>{children}</CountsContext.Provider>;
}

// ---------- page ----------
export function AdminScreen({
  children,
  refreshing,
  onRefresh,
  bottomSpace = 130,
}: {
  children: ReactNode;
  refreshing?: boolean;
  onRefresh?: () => void;
  bottomSpace?: number;
}) {
  const insets = useSafeAreaInsets();
  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: O.bg }}
      contentContainerStyle={{ paddingBottom: insets.bottom + bottomSpace }}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      refreshControl={onRefresh ? <RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} tintColor={O.blue} /> : undefined}
    >
      {children}
    </ScrollView>
  );
}

function RoundIcon({ icon, label, onPress, dot }: { icon: IconName; label: string; onPress: () => void; dot?: boolean }) {
  return (
    <PressableScale onPress={onPress} accessibilityRole="button" accessibilityLabel={label} style={[styles.round, oShadow]}>
      <Ionicons name={icon} size={20} color={O.ink} />
      {dot ? <View style={styles.dot} /> : null}
    </PressableScale>
  );
}

/** Main-tab header: the Romoa mark, bell and avatar, then a big bold title. */
export function AdminTop({ title, sub }: { title?: string; sub?: string }) {
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const counts = useAdminCounts();
  return (
    <View style={{ paddingTop: insets.top + 14, paddingHorizontal: 20, gap: 18 }}>
      <View style={styles.topRow}>
        <View style={styles.logo}>
          <T size={22} weight="700" color={O.white} style={{ fontWeight: '800' }}>
            R
          </T>
        </View>
        <View style={{ flex: 1 }}>
          <T size={20} weight="700" style={{ fontWeight: '800', letterSpacing: -0.4 }}>
            Romoa
          </T>
          <T size={13} color={O.muted}>
            Admin control centre
          </T>
        </View>
        <RoundIcon
          icon="notifications-outline"
          label="What admins did"
          dot={counts.reports + counts.disputes > 0}
          onPress={() => router.push('/admin/activity' as never)}
        />
        <PressableScale
          onPress={() => router.navigate('/admin/more' as never)}
          accessibilityRole="button"
          accessibilityLabel="Your admin account"
          style={[styles.avatar, oShadow]}
        >
          <T size={16} weight="700" color={O.white} style={{ fontWeight: '800' }}>
            {(user?.full_name ?? 'A').slice(0, 1).toUpperCase()}
          </T>
        </PressableScale>
      </View>
      {title ? (
        <View style={{ gap: 4 }}>
          <T size={30} weight="700" style={styles.h1}>
            {title}
          </T>
          {sub ? (
            <T size={14} color={O.muted}>
              {sub}
            </T>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

/** Header for a screen opened from another one: round back button and a bold title. */
export function AdminBack({ title, sub, right, onBack }: { title: string; sub?: string; right?: ReactNode; onBack?: () => void }) {
  const insets = useSafeAreaInsets();
  const nav = useRouter();
  return (
    <View style={{ paddingTop: insets.top + 14, paddingHorizontal: 20, gap: 16 }}>
      <View style={styles.topRow}>
        <RoundIcon
          icon="arrow-back"
          label="Back"
          onPress={() => (onBack ? onBack() : nav.canGoBack() ? nav.back() : nav.replace('/admin' as never))}
        />
        <View style={{ flex: 1 }} />
        {right}
      </View>
      <View style={{ gap: 4 }}>
        <T size={28} weight="700" style={styles.h1}>
          {title}
        </T>
        {sub ? (
          <T size={14} color={O.muted}>
            {sub}
          </T>
        ) : null}
      </View>
    </View>
  );
}

/** Older name for the header, kept for screens that still use it. */
export function AdminHeader({ title, sub, onBack, right }: { title: string; sub?: string; onBack?: () => void; right?: ReactNode }) {
  return onBack ? <AdminBack title={title} sub={sub} onBack={onBack} right={right} /> : <AdminTop title={title} sub={sub} />;
}

// ---------- tab bar ----------
export interface AdminTab {
  label: string;
  icon: IconName;
  iconOn: IconName;
}

/** White bar with icon and label. Screens that are not tabs light up the tab they belong to. */
export function AdminTabBar({
  state,
  tabs,
  parent,
  badges,
}: BottomTabBarProps & { tabs: Record<string, AdminTab>; parent: Record<string, string>; badges: Record<string, number> }) {
  const insets = useSafeAreaInsets();
  const nav = useRouter();
  const current = state.routes[state.index]?.name ?? 'index';
  const on = tabs[current] ? current : (parent[current] ?? 'index');
  return (
    <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, 10) }]}>
      {(Object.entries(tabs) as [string, AdminTab][]).map(([name, meta]) => {
        const focused = on === name;
        const color = focused ? O.blue : O.muted;
        const n = badges[name] ?? 0;
        return (
          <Pressable
            key={name}
            accessibilityRole="tab"
            accessibilityState={{ selected: focused }}
            accessibilityLabel={n ? `${meta.label}, ${n} waiting` : meta.label}
            style={styles.tab}
            onPress={() => {
              if (current === name) return;
              haptic.select();
              nav.navigate((name === 'index' ? '/admin' : `/admin/${name}`) as never);
            }}
          >
            <View>
              <Ionicons name={focused ? meta.iconOn : meta.icon} size={23} color={color} />
              {n ? (
                <View style={styles.badge}>
                  <T size={10} weight="700" color={O.white}>
                    {n > 9 ? '9+' : String(n)}
                  </T>
                </View>
              ) : null}
            </View>
            <T size={11} weight={focused ? '700' : '600'} color={color}>
              {meta.label}
            </T>
          </Pressable>
        );
      })}
    </View>
  );
}

// ---------- building blocks ----------
export function OCard({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.card, oShadow, style]}>{children}</View>;
}

export function OTitle({ title, action, onAction }: { title: string; action?: string; onAction?: () => void }) {
  return (
    <View style={styles.titleRow}>
      <T size={19} weight="700" style={{ fontWeight: '800', letterSpacing: -0.3 }}>
        {title}
      </T>
      {action && onAction ? (
        <Pressable onPress={onAction} accessibilityRole="button" hitSlop={10}>
          <T size={14} weight="700" color={O.blue}>
            {action}
          </T>
        </Pressable>
      ) : null}
    </View>
  );
}

export function Label({ children }: { children: ReactNode }) {
  return (
    <T size={12} weight="600" color={O.muted} style={{ letterSpacing: 0.3 }}>
      {children}
    </T>
  );
}

/** Soft segmented control: the chosen option turns white with blue text. */
export function OSeg<K extends string>({
  options,
  value,
  onChange,
}: {
  options: { key: K; label: string }[];
  value: K;
  onChange: (k: K) => void;
}) {
  return (
    <View style={styles.seg} accessibilityRole="tablist">
      {options.map((o) => {
        const on = o.key === value;
        return (
          <Pressable
            key={o.key}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            onPress={() => {
              if (!on) {
                haptic.select();
                onChange(o.key);
              }
            }}
            style={[styles.segItem, on ? [styles.segOn, oShadow] : null]}
          >
            <T size={13} weight="600" color={on ? O.blue : O.muted} lines={1}>
              {o.label}
            </T>
          </Pressable>
        );
      })}
    </View>
  );
}

/** A row of chips; the chosen one is solid blue. */
export function OChips<K extends string>({
  options,
  value,
  onChange,
}: {
  options: { key: K; label: string }[];
  value: K;
  onChange: (k: K) => void;
}) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: 20 }} style={{ marginHorizontal: -20 }}>
      {options.map((o) => (
        <Pill key={o.key} label={o.label} on={o.key === value} onPress={() => onChange(o.key)} />
      ))}
    </ScrollView>
  );
}

export function Pill({ label, on, onPress, small }: { label: string; on: boolean; onPress: () => void; small?: boolean }) {
  return (
    <PressableScale
      onPress={onPress}
      haptic="select"
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      accessibilityLabel={label}
      style={[styles.pill, small ? { minHeight: 34, paddingHorizontal: 12 } : null, { backgroundColor: on ? O.blue : O.fill }]}
    >
      <T size={13} weight="600" color={on ? O.white : O.ink}>
        {label}
      </T>
    </PressableScale>
  );
}

type BtnTone = 'blue' | 'white' | 'soft' | 'green' | 'red' | 'redSoft' | 'greenSoft';
const BTN: Record<BtnTone, { bg: string; ink: string }> = {
  blue: { bg: O.blue, ink: O.white },
  white: { bg: O.white, ink: O.ink },
  soft: { bg: O.blueBg, ink: O.blue },
  green: { bg: O.green, ink: O.white },
  red: { bg: O.red, ink: O.white },
  redSoft: { bg: O.redBg, ink: O.red },
  greenSoft: { bg: O.greenBg, ink: O.green },
};

/** Round button. Big ones (the main action of a screen) are taller and carry a blue glow. */
export function OButton({
  label,
  onPress,
  tone = 'blue',
  icon,
  disabled,
  busy,
  big,
  flex,
}: {
  label: string;
  onPress: () => void;
  tone?: BtnTone;
  icon?: IconName;
  disabled?: boolean;
  busy?: boolean;
  big?: boolean;
  flex?: number;
}) {
  const look = BTN[tone];
  return (
    <PressableScale
      onPress={onPress}
      disabled={disabled || busy}
      accessibilityRole="button"
      accessibilityLabel={label}
      haptic={tone === 'blue' || tone === 'green' || tone === 'red' ? 'firm' : 'tap'}
      outerStyle={flex ? { flex } : { alignSelf: 'stretch' }}
      style={[
        styles.btn,
        { backgroundColor: look.bg, minHeight: big ? 54 : 46 },
        tone === 'white' ? oShadow : null,
        big && tone === 'blue' ? blueShadow : null,
      ]}
    >
      {icon ? <Ionicons name={icon} size={big ? 19 : 17} color={look.ink} /> : null}
      <T size={big ? 16 : 14} weight="700" color={look.ink} lines={1}>
        {busy ? 'One moment…' : label}
      </T>
    </PressableScale>
  );
}

export function IconTile({ icon, tone = 'blue', size = 46 }: { icon: IconName; tone?: Tone; size?: number }) {
  const [ink, bg] = TONE[tone];
  return (
    <View style={{ width: size, height: size, borderRadius: size / 3, backgroundColor: bg, alignItems: 'center', justifyContent: 'center' }}>
      <Ionicons name={icon} size={Math.round(size * 0.46)} color={ink} />
    </View>
  );
}

export function Tag({ label, tone, bg, ink }: { label: string; tone?: Tone; bg?: string; ink?: string }) {
  const [i, b] = tone ? TONE[tone] : [ink ?? O.ink, bg ?? O.fill];
  return (
    <View style={{ paddingHorizontal: 9, paddingVertical: 3, borderRadius: 999, backgroundColor: b, alignSelf: 'flex-start' }}>
      <T size={11} weight="700" color={i}>
        {label}
      </T>
    </View>
  );
}

export function Field({ label, hint, style, ...input }: TextInputProps & { label: string; hint?: string; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[{ gap: 6 }, style]}>
      <Label>{label}</Label>
      <TextInput
        placeholderTextColor={O.faint}
        accessibilityLabel={label}
        {...input}
        style={[styles.input, input.multiline ? { minHeight: 96, paddingTop: 12, textAlignVertical: 'top' } : null]}
      />
      {hint ? (
        <T size={12} color={O.muted}>
          {hint}
        </T>
      ) : null}
    </View>
  );
}

export function Avatar({ name, size = 40, tone = 'blue' }: { name: string; size?: number; tone?: Tone }) {
  const [ink, bg] = TONE[tone];
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join('');
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: bg, alignItems: 'center', justifyContent: 'center' }}>
      <T size={Math.round(size * 0.36)} weight="700" color={ink}>
        {initials || '?'}
      </T>
    </View>
  );
}

export function Empty({ icon, text }: { icon: IconName; text: string }) {
  return (
    <View style={{ alignItems: 'center', gap: 10, paddingVertical: 30 }}>
      <IconTile icon={icon} tone="green" size={52} />
      <T size={15} weight="600" color={O.muted} style={{ textAlign: 'center' }}>
        {text}
      </T>
    </View>
  );
}

/** A thin bar showing how far a value is along. */
export function Bar({ pct, color = O.blue, height = 8 }: { pct: number; color?: string; height?: number }) {
  return (
    <View style={{ height, borderRadius: height / 2, backgroundColor: O.soft, overflow: 'hidden', flex: 1 }}>
      <View style={{ width: `${Math.max(0, Math.min(100, pct))}%`, height, borderRadius: height / 2, backgroundColor: color }} />
    </View>
  );
}

export const scoreTone = (s: number): Tone => (s < 45 ? 'red' : s < 70 ? 'amber' : 'green');

// ---------- formatting ----------
export const ADMIN_INK = O.ink;

/** $1,234 (no cents when whole). Admin totals are shown in US dollars. */
export const usd = (cents: number) =>
  `${cents < 0 ? '−' : ''}$${(Math.abs(cents) / 100).toLocaleString('en-US', { minimumFractionDigits: cents % 100 ? 2 : 0, maximumFractionDigits: 2 })}`;

/** "5 min ago", "3 h ago", "Yesterday", "Mon 7 Dec". */
export function when(iso: string): string {
  const d = new Date(iso);
  const mins = Math.round((Date.now() - d.getTime()) / 60_000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins} min ago`;
  if (mins < 24 * 60) return `${Math.round(mins / 60)} h ago`;
  if (mins < 48 * 60) return 'Yesterday';
  return d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
}

export const dayLabel = (iso: string) =>
  new Date(`${iso.slice(0, 10)}T00:00:00`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });

export const minutes = (m: number | null) => (m == null ? '–' : m < 60 ? `${m} min` : `${Math.round(m / 60)} h`);

/** Older small button, kept for screens that still use it. */
export function SmallButton({
  label,
  onPress,
  tone = 'ghost',
  icon,
  disabled,
  flex,
}: {
  label: string;
  onPress: () => void;
  tone?: 'ghost' | 'blue' | 'green' | 'red' | 'redGhost' | 'amber';
  icon?: IconName;
  disabled?: boolean;
  flex?: boolean;
}) {
  const map = { ghost: 'white', blue: 'blue', green: 'green', red: 'red', redGhost: 'redSoft', amber: 'soft' } as const;
  return <OButton label={label} onPress={onPress} tone={map[tone]} icon={icon} disabled={disabled} flex={flex ? 1 : undefined} />;
}

const styles = StyleSheet.create({
  topRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  logo: { width: 46, height: 46, borderRadius: 15, backgroundColor: O.blue, alignItems: 'center', justifyContent: 'center' },
  round: { width: 46, height: 46, borderRadius: 23, backgroundColor: O.white, alignItems: 'center', justifyContent: 'center' },
  dot: { position: 'absolute', top: 11, right: 12, width: 9, height: 9, borderRadius: 5, backgroundColor: O.red, borderWidth: 2, borderColor: O.white },
  avatar: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: O.ink,
    borderWidth: 3,
    borderColor: O.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  h1: { fontWeight: '800', letterSpacing: -0.6, lineHeight: 36 },
  bar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    paddingTop: 8,
    paddingHorizontal: 8,
    backgroundColor: O.white,
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    ...Platform.select<ViewStyle>({
      ios: { shadowColor: '#1769F2', shadowOpacity: 0.08, shadowRadius: 18, shadowOffset: { width: 0, height: -6 } },
      default: { elevation: 12 },
    }),
  },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 4, minHeight: 52 },
  badge: {
    position: 'absolute',
    top: -6,
    right: -12,
    minWidth: 18,
    height: 18,
    paddingHorizontal: 4,
    borderRadius: 9,
    backgroundColor: O.red,
    borderWidth: 2,
    borderColor: O.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  card: { borderRadius: 22, backgroundColor: O.white },
  titleRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  seg: { flexDirection: 'row', gap: 4, padding: 4, borderRadius: 999, backgroundColor: O.blueBg },
  segItem: { flex: 1, minHeight: 40, borderRadius: 999, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
  segOn: { backgroundColor: O.white },
  pill: { minHeight: 38, paddingHorizontal: 16, borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
  btn: { borderRadius: 999, paddingHorizontal: 18, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center' },
  input: {
    minHeight: 50,
    borderRadius: 14,
    backgroundColor: O.fill,
    paddingHorizontal: 14,
    fontSize: 15,
    color: O.ink,
  },
});

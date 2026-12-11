// Shared pieces for the admin section: waiting counts for the tab badges, the screen header, small helpers.
import { Ionicons } from '@expo/vector-icons';
import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { api } from './api';
import { C, type IconName, PressableScale, T } from './ui';

interface Counts {
  waiting: number;
  reports: number;
  refresh: () => void;
}

const CountsContext = createContext<Counts>({ waiting: 0, reports: 0, refresh: () => undefined });
export const useAdminCounts = () => useContext(CountsContext);

export function AdminProvider({ children }: { children: ReactNode }) {
  const [waiting, setWaiting] = useState(0);
  const [reports, setReports] = useState(0);
  const refresh = useCallback(() => {
    api.admin
      .overview('today')
      .then((o) => {
        setWaiting(o.todo.waiting);
        setReports(o.todo.reports);
      })
      .catch(() => undefined);
  }, []);
  useEffect(() => {
    refresh();
    const t = setInterval(refresh, 60_000);
    return () => clearInterval(t);
  }, [refresh]);
  const value = useMemo(() => ({ waiting, reports, refresh }), [waiting, reports, refresh]);
  return <CountsContext.Provider value={value}>{children}</CountsContext.Provider>;
}

/** Dark header with the shield, used on every admin screen. */
export function AdminHeader({ title, sub, onBack, right }: { title: string; sub?: string; onBack?: () => void; right?: ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.head, { paddingTop: insets.top + 12 }]}>
      {onBack ? (
        <PressableScale onPress={onBack} accessibilityRole="button" accessibilityLabel="Back" style={styles.back}>
          <Ionicons name="chevron-back" size={22} color="#FFFFFF" />
        </PressableScale>
      ) : (
        <View style={styles.shield}>
          <Ionicons name="shield-checkmark" size={18} color="#FFFFFF" />
        </View>
      )}
      <View style={{ flex: 1, gap: 2 }}>
        <T size={22} weight="700" color="#FFFFFF" lines={1}>
          {title}
        </T>
        {sub ? (
          <T size={13} color="#CBD5E1" lines={1}>
            {sub}
          </T>
        ) : null}
      </View>
      {right}
    </View>
  );
}

export const ADMIN_INK = '#0F172A';

/** $1,234 (no cents when whole). Admin totals are shown in US dollars. */
export const usd = (cents: number) =>
  `$${(cents / 100).toLocaleString('en-US', { minimumFractionDigits: cents % 100 ? 2 : 0, maximumFractionDigits: 2 })}`;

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

export function Tag({ label, bg, ink }: { label: string; bg: string; ink: string }) {
  return (
    <View style={{ paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8, backgroundColor: bg, alignSelf: 'flex-start' }}>
      <T size={11} weight="700" color={ink}>
        {label}
      </T>
    </View>
  );
}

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
  const look = {
    ghost: { bg: '#FFFFFF', ink: C.ink, border: C.edge },
    blue: { bg: C.primary, ink: '#FFFFFF', border: C.primary },
    green: { bg: C.green, ink: '#FFFFFF', border: C.green },
    red: { bg: C.red, ink: '#FFFFFF', border: C.red },
    redGhost: { bg: '#FFFFFF', ink: C.red, border: '#FECACA' },
    amber: { bg: '#FEF3C7', ink: '#92400E', border: '#FEF3C7' },
  }[tone];
  return (
    <PressableScale
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      outerStyle={flex ? { flex: 1 } : undefined}
      style={[styles.btn, { backgroundColor: look.bg, borderColor: look.border }]}
    >
      {icon ? <Ionicons name={icon} size={16} color={look.ink} /> : null}
      <T size={13} weight="700" color={look.ink} lines={1}>
        {label}
      </T>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 20,
    paddingBottom: 22,
    backgroundColor: '#0F172A',
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
  },
  shield: { width: 40, height: 40, borderRadius: 14, backgroundColor: '#1D4ED8', alignItems: 'center', justifyContent: 'center' },
  back: { width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.12)', alignItems: 'center', justifyContent: 'center' },
  btn: {
    minHeight: 42,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: 1.5,
    flexDirection: 'row',
    gap: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

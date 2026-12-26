import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { useAuth } from '../../src/auth';
import { useBiz } from '../../src/business';
import { H as C } from '../../src/host';
import { FadeIn, type IconName, PressableScale, Screen, T } from '../../src/ui';

interface Row {
  href: string;
  icon: IconName;
  title: string;
  sub: string;
  owner?: boolean;
}

const GROUPS: { label: string; rows: Row[] }[] = [
  {
    label: 'Your stay',
    rows: [
      { href: '/business/listings', icon: 'bed-outline', title: 'Rooms & extras', sub: 'Rooms, prices, photos and the extras you offer', owner: true },
      { href: '/business-tools/calendar', icon: 'calendar-outline', title: 'Calendar', sub: 'Open, close and price nights', owner: true },
      { href: '/business-profile', icon: 'storefront-outline', title: 'Business profile', sub: 'What travellers see about you', owner: true },
    ],
  },
  {
    label: 'Money and guests',
    rows: [
      { href: '/business/earnings', icon: 'wallet-outline', title: 'Money', sub: 'Earned, paid out and coming', owner: true },
      { href: '/business-tools/updates', icon: 'megaphone-outline', title: 'Updates', sub: 'Tell travellers what is happening', owner: true },
      { href: '/business-tools/deals', icon: 'pricetag-outline', title: 'Deals', sub: 'Fill quiet nights with the right offer', owner: true },
    ],
  },
  {
    label: 'Help',
    rows: [{ href: '/help', icon: 'help-buoy-outline', title: 'Help & complaints', sub: 'Talk to Romoa about a problem' }],
  },
];

/** Everything that isn't a tab, in one list. */
export default function BizMenu() {
  const { me } = useBiz();
  const { user, signOut } = useAuth();
  const owner = me?.is_owner ?? true;
  return (
    <Screen background={C.page}>
      <View style={styles.pad}>
        <FadeIn style={{ gap: 4 }}>
          <T size={12} weight="700" color={C.faint} style={{ letterSpacing: 1 }}>
            ROMOA HOST
          </T>
          <T size={28} weight="700" style={{ letterSpacing: -0.7 }}>
            Menu
          </T>
          {user ? (
            <T size={14} color={C.muted}>
              {user.full_name} · {owner ? 'Owner' : 'Staff'}
            </T>
          ) : null}
        </FadeIn>
        {GROUPS.map((g, gi) => {
          const rows = g.rows.filter((r) => owner || !r.owner);
          if (!rows.length) return null;
          return (
            <FadeIn key={g.label} index={gi + 1} style={{ gap: 8 }}>
              <T size={11} weight="700" color={C.faint} style={{ letterSpacing: 1.2 }}>
                {g.label.toUpperCase()}
              </T>
              <View style={styles.card}>
                {rows.map((r, i) => (
                  <PressableScale
                    key={r.title}
                    onPress={() => router.push(r.href as never)}
                    accessibilityRole="button"
                    accessibilityLabel={r.title}
                    style={[styles.row, i === rows.length - 1 && { borderBottomWidth: 0 }]}
                  >
                    <View style={styles.icon}>
                      <Ionicons name={r.icon} size={18} color={C.primary} />
                    </View>
                    <View style={{ flex: 1, gap: 1 }}>
                      <T size={15} weight="600">
                        {r.title}
                      </T>
                      <T size={12} color={C.faint}>
                        {r.sub}
                      </T>
                    </View>
                    <Ionicons name="chevron-forward" size={16} color={C.slate} />
                  </PressableScale>
                ))}
              </View>
            </FadeIn>
          );
        })}
        <FadeIn index={5}>
          <PressableScale onPress={() => signOut()} accessibilityRole="button" style={styles.signOut}>
            <T size={15} weight="600" color={C.red}>
              Sign out
            </T>
          </PressableScale>
        </FadeIn>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  pad: { paddingHorizontal: 20, gap: 20 },
  card: { borderRadius: 14, backgroundColor: C.white, borderWidth: 1, borderColor: C.line, paddingHorizontal: 14 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: C.line },
  icon: { width: 34, height: 34, borderRadius: 10, backgroundColor: C.soft, alignItems: 'center', justifyContent: 'center' },
  signOut: { height: 48, borderRadius: 12, borderWidth: 1, borderColor: '#EBC7C7', backgroundColor: C.white, alignItems: 'center', justifyContent: 'center' },
});

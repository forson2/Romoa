import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AdminScreen, AdminTop, Avatar, O, OButton, OCard, OTitle, Tag, type Tone, useAdminCounts, when } from '../../src/admin';
import { api, errorMessage } from '../../src/api';
import { useAuth } from '../../src/auth';
import { dialog } from '../../src/dialog';
import type { AdminActivity, AdminPayouts, AdminPerson } from '../../src/types';
import { ErrorState, FadeIn, type IconName, PressableScale, Skeleton, T, haptic, smooth, useToast } from '../../src/ui';


type Tool = { title: string; sub: string; icon: IconName; tone: Tone; to: string };
const GROUPS: { label: string; rows: Tool[] }[] = [
  {
    label: 'Marketplace',
    rows: [
      { title: 'Places', sub: 'Waiting, live and paused places', icon: 'storefront-outline', tone: 'blue', to: '/admin/businesses' },
      { title: 'Destinations', sub: 'Add and edit cities, coming soon', icon: 'location-outline', tone: 'blue', to: '/admin/destinations' },
      { title: 'Help desk', sub: 'Every help request', icon: 'chatbubble-ellipses-outline', tone: 'blue', to: '/admin/help' },
      { title: 'Messages from Romoa', sub: 'To every traveller or business inbox', icon: 'mail-outline', tone: 'blue', to: '/admin/broadcast' },
      { title: 'Travel alerts', sub: 'Tell a whole city', icon: 'megaphone-outline', tone: 'amber', to: '/admin/alerts' },
      { title: 'Place health', sub: 'Scores for every live place', icon: 'pulse-outline', tone: 'amber', to: '/admin/health' },
      { title: 'Disputes', sub: 'Open and decided', icon: 'scale-outline', tone: 'red', to: '/admin/disputes' },
      { title: 'Safety reports', sub: 'From chats between travellers and places', icon: 'shield-outline', tone: 'red', to: '/admin/reports' },
    ],
  },
  {
    label: 'Insight',
    rows: [
      { title: 'Analytics', sub: 'Bookings, money, top destinations', icon: 'stats-chart-outline', tone: 'blue', to: '/admin/analytics' },
      { title: 'Audit log', sub: 'Every admin action, who and when', icon: 'list-outline', tone: 'grey', to: '/admin/activity' },
      { title: 'Bookings', sub: 'Look up any booking, refunds', icon: 'receipt-outline', tone: 'grey', to: '/admin/bookings' },
      { title: 'People', sub: 'Look up any traveller or business', icon: 'people-outline', tone: 'grey', to: '/admin/people' },
    ],
  },
];

export default function AdminMore() {
  const { user, signOut } = useAuth();
  const { reports } = useAdminCounts();
  const toast = useToast();
  const owner = user?.admin_level === 'owner';
  const [pay, setPay] = useState<AdminPayouts | null>(null);
  const [fee, setFee] = useState<number | null>(null);
  const [savedFee, setSavedFee] = useState<number | null>(null);
  const [people, setPeople] = useState<AdminPerson[]>([]);
  const [log, setLog] = useState<AdminActivity[]>([]);
  const [error, setError] = useState<string | null>(null);
  
  const load = useCallback(async () => {
    setError(null);
    try {
      const [p, f, a, l] = await Promise.all([api.admin.payouts(), api.admin.fee(), api.admin.admins(), api.admin.activity(40)]);
      smooth();
      setPay(p);
      setFee(f.bps);
      setSavedFee(f.bps);
      setPeople(a);
      setLog(l);
    } catch (e) {
      setError(errorMessage(e));
    }
  }, []);
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const saveFee = () => {
    if (fee == null || savedFee == null) return;
    dialog(
      `Change the booking fee to ${fee / 100}%?`,
      'New bookings only. Bookings already made keep the fee they had.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Save fee',
          onPress: async () => {
            try {
              const f = await api.admin.setFee(fee);
              haptic.success();
              setSavedFee(f.bps);
              toast(`Booking fee is now ${f.percent}%`);
              setLog(await api.admin.activity(40));
            } catch (e) {
              dialog('Could not save', errorMessage(e));
            }
          },
        },
      ],
    );
  };

  const logOut = () =>
    dialog('Log out of admin?', 'Next time you sign in, we email you a new code.', [
      { text: 'Stay', style: 'cancel' },
      { text: 'Log out', style: 'destructive', onPress: () => signOut() },
    ]);

  const loading = !pay && !error;
  const example = fee == null ? 0 : (200 * fee) / 10000;

  return (
    <AdminScreen>
      <AdminTop title="More" sub="Places, insight, rules and your team" />
      <View style={{ padding: 20, gap: 16 }}>
        {error && !pay ? <ErrorState message={error} onRetry={load} /> : null}
        {loading ? <Skeleton style={{ height: 240 }} /> : null}

        {user ? (
          <FadeIn style={styles.account}>
            <View style={styles.meBadge}>
              <T size={15} weight="700" color={O.white}>
                {user.full_name.split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase()}
              </T>
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <T size={16} weight="600" color={O.white}>
                {user.full_name}
              </T>
              <T size={13} color="#9BA3B0" lines={1}>
                {owner ? 'Owner' : 'Support'} · {user.email}
              </T>
            </View>
          </FadeIn>
        ) : null}

        {GROUPS.map((g, gi) => (
          <FadeIn key={g.label} index={gi + 1} style={{ gap: 8 }}>
            <T size={12} weight="600" color="#727985" style={{ letterSpacing: 0.9 }}>
              {g.label.toUpperCase()}
            </T>
            <View style={styles.group}>
              {g.rows.map((t, i) => (
                <PressableScale
                  key={t.to}
                  onPress={() => router.navigate(t.to as never)}
                  accessibilityRole="button"
                  accessibilityLabel={t.title}
                  scaleTo={0.98}
                  style={[styles.tool, i ? { borderTopWidth: 1, borderTopColor: '#EEF0F3' } : null]}
                >
                  <View style={styles.toolIcon}>
                    <Ionicons name={t.icon} size={17} color={O.ink} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <T size={15} weight="600">
                      {t.title}
                    </T>
                    <T size={12.5} color="#727985" lines={1}>
                      {t.to === '/admin/reports' && reports ? `${reports} open` : t.sub}
                    </T>
                  </View>
                  <Ionicons name="chevron-forward" size={16} color="#A3A8B1" />
                </PressableScale>
              ))}
            </View>
          </FadeIn>
        ))}

        <T size={12} weight="600" color="#727985" style={{ letterSpacing: 0.9, marginTop: 4 }}>
          SETTINGS · RULES & TEAM
        </T>
        {fee != null ? (
          <FadeIn index={1}>
            <OCard style={{ padding: 18, gap: 10 }}>
              <T size={16} weight="700">
                Booking fee
              </T>
              <View style={styles.feeRow}>
                <PressableScale
                  onPress={() => setFee((f) => Math.max(0, (f ?? 0) - 100))}
                  disabled={!owner}
                  accessibilityRole="button"
                  accessibilityLabel="Lower fee"
                  style={styles.round}
                >
                  <T size={22} weight="700" color={O.blue}>
                    −
                  </T>
                </PressableScale>
                <T size={34} weight="700" style={{ flex: 1, textAlign: 'center', fontWeight: '800' }}>
                  {fee / 100}%
                </T>
                <PressableScale
                  onPress={() => setFee((f) => Math.min(3000, (f ?? 0) + 100))}
                  disabled={!owner}
                  accessibilityRole="button"
                  accessibilityLabel="Raise fee"
                  style={styles.round}
                >
                  <T size={22} weight="700" color={O.blue}>
                    +
                  </T>
                </PressableScale>
              </View>
              <T size={12} color={O.muted}>
                On a $200 booking Romoa keeps ${example} and the place gets ${200 - example}.
                {owner ? '' : ' Only the owner can change it.'}
              </T>
              {owner && fee !== savedFee ? <OButton label="Save new fee" onPress={saveFee} /> : null}
            </OCard>
          </FadeIn>
        ) : null}

        {people.length ? (
          <FadeIn index={2}>
            <OCard style={{ padding: 18, gap: 12 }}>
              <T size={16} weight="700">
                Admins
              </T>
              {people.map((p) => (
                <View key={p.id} style={[styles.person, p.active ? null : { opacity: 0.5 }]}>
                  <Avatar name={p.name} size={38} tone={p.level === 'owner' ? 'blue' : 'green'} />
                  <View style={{ flex: 1 }}>
                    <T size={14} weight="700">
                      {p.name}
                      {p.me ? ' (you)' : ''}
                    </T>
                    <T size={12} color={O.muted} lines={1}>
                      {p.active ? (p.last_seen_at ? `Signed in ${when(p.last_seen_at).toLowerCase()}` : 'Never signed in') : 'Removed'}
                    </T>
                  </View>
                  <Tag label={p.level === 'owner' ? 'Owner' : 'Support'} tone={p.level === 'owner' ? 'blue' : 'grey'} />
                </View>
              ))}
              <View style={styles.hint}>
                <T size={12} color={O.muted}>
                  The owner adds admins on the server:{' '}
                  <T size={12} weight="700" color={O.ink} style={{ fontFamily: 'monospace' }}>
                    python -m app.make_admin email "Name"
                  </T>
                  . Each admin has their own password and gets an email code every time they sign in.
                </T>
              </View>
            </OCard>
          </FadeIn>
        ) : null}

        {log.length ? (
          <FadeIn index={3}>
            <OCard style={{ padding: 18, gap: 2 }}>
              <OTitle title="What admins did" action="See all" onAction={() => router.navigate('/admin/activity' as never)} />
              {log.slice(0, 5).map((l, i) => (
                <View key={`${l.at}${i}`} style={styles.logRow}>
                  <T size={13} style={{ flex: 1 }}>
                    {l.mine ? 'You' : l.who} · {l.text}
                  </T>
                  <T size={11} color={O.faint}>
                    {when(l.at)}
                  </T>
                </View>
              ))}
            </OCard>
          </FadeIn>
        ) : null}

        <OCard style={{ padding: 18, gap: 12 }}>
          <T size={16} weight="700">
            Your admin account
          </T>
          <T size={13} color={O.muted}>
            {user?.full_name} · {owner ? 'Owner' : 'Support'} · {user?.email}
          </T>
          <OButton label="Log out" tone="redSoft" icon="log-out-outline" onPress={logOut} />
        </OCard>
      </View>
    </AdminScreen>
  );
}

const styles = StyleSheet.create({
  account: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 12, backgroundColor: O.ink },
  meBadge: { width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(255,255,255,0.14)', alignItems: 'center', justifyContent: 'center' },
  group: { borderRadius: 12, backgroundColor: O.white, borderWidth: 1, borderColor: O.line, paddingHorizontal: 14 },
  toolIcon: { width: 34, height: 34, borderRadius: 10, backgroundColor: '#EEF0F3', alignItems: 'center', justifyContent: 'center' },
  tool: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  feeRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  round: { width: 46, height: 46, borderRadius: 23, backgroundColor: O.blueBg, alignItems: 'center', justifyContent: 'center' },
  person: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  hint: { padding: 12, borderRadius: 14, backgroundColor: O.fill },
  logRow: { flexDirection: 'row', gap: 10, paddingVertical: 8, borderTopWidth: 1, borderTopColor: O.line },
});

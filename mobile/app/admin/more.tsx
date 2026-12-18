import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AdminScreen, AdminTop, Avatar, IconTile, O, OButton, OCard, OTitle, Tag, type Tone, useAdminCounts, usd, when } from '../../src/admin';
import { api, errorMessage } from '../../src/api';
import { useAuth } from '../../src/auth';
import { dialog } from '../../src/dialog';
import type { AdminActivity, AdminPayouts, AdminPerson } from '../../src/types';
import { ErrorState, FadeIn, type IconName, PressableScale, Skeleton, T, haptic, smooth, useToast } from '../../src/ui';

const day = (iso: string) => new Date(`${iso}T00:00:00`).toLocaleDateString('en-GB', { weekday: 'long' });

const TOOLS: { title: string; sub: string; icon: IconName; tone: Tone; to: string }[] = [
  { title: 'Money', sub: 'What Romoa holds, payouts, statements', icon: 'wallet', tone: 'green', to: '/admin/money' },
  { title: 'Destinations', sub: 'Add and edit cities, coming soon', icon: 'location', tone: 'blue', to: '/admin/destinations' },
  { title: 'People', sub: 'Look up any traveller or business', icon: 'people', tone: 'blue', to: '/admin/people' },
  { title: 'Message everyone', sub: 'To every traveller or business inbox', icon: 'mail', tone: 'blue', to: '/admin/broadcast' },
  { title: 'Travel alerts', sub: 'Tell a whole city', icon: 'megaphone', tone: 'amber', to: '/admin/alerts' },
  { title: 'Analytics', sub: 'Travellers, bookings, what they need', icon: 'stats-chart', tone: 'blue', to: '/admin/analytics' },
  { title: 'Place health', sub: 'Scores for every live place', icon: 'pulse', tone: 'amber', to: '/admin/health' },
  { title: 'Safety reports', sub: 'From chats between travellers and places', icon: 'shield', tone: 'red', to: '/admin/reports' },
  { title: 'Bookings', sub: 'Look up any booking, refunds', icon: 'receipt', tone: 'grey', to: '/admin/bookings' },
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
      <AdminTop title="More" sub="Tools, the booking fee and your team" />
      <View style={{ padding: 20, gap: 16 }}>
        {error && !pay ? <ErrorState message={error} onRetry={load} /> : null}
        {loading ? <Skeleton style={{ height: 240 }} /> : null}

        <FadeIn>
          <OCard style={{ paddingVertical: 6 }}>
            {TOOLS.map((t, i) => (
              <PressableScale
                key={t.to}
                onPress={() => router.navigate(t.to as never)}
                accessibilityRole="button"
                accessibilityLabel={t.title}
                scaleTo={0.98}
                style={[styles.tool, i ? { borderTopWidth: 1, borderTopColor: O.line } : null]}
              >
                <IconTile icon={t.icon} tone={t.tone} size={42} />
                <View style={{ flex: 1 }}>
                  <T size={15} weight="700">
                    {t.title}
                  </T>
                  <T size={12} color={O.muted}>
                    {t.to === '/admin/money' && pay ? (pay.due_cents ? `${usd(pay.due_cents)} to send ${day(pay.payday)}` : t.sub) : t.to === '/admin/reports' && reports ? `${reports} open` : t.sub}
                  </T>
                </View>
                <Ionicons name="chevron-forward" size={18} color={O.blue} />
              </PressableScale>
            ))}
          </OCard>
        </FadeIn>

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
  tool: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingHorizontal: 16 },
  feeRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  round: { width: 46, height: 46, borderRadius: 23, backgroundColor: O.blueBg, alignItems: 'center', justifyContent: 'center' },
  person: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  hint: { padding: 12, borderRadius: 14, backgroundColor: O.fill },
  logRow: { flexDirection: 'row', gap: 10, paddingVertical: 8, borderTopWidth: 1, borderTopColor: O.line },
});

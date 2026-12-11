import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AdminHeader, SmallButton, Tag, usd, when } from '../../src/admin';
import { api, errorMessage } from '../../src/api';
import { useAuth } from '../../src/auth';
import { dialog } from '../../src/dialog';
import type { AdminActivity, AdminPayouts, AdminPerson } from '../../src/types';
import { C, Card, ErrorState, FadeIn, PressableScale, Screen, Skeleton, T, haptic, smooth, useToast } from '../../src/ui';

const day = (iso: string) => new Date(`${iso}T00:00:00`).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'short' });

export default function AdminMore() {
  const { user, signOut } = useAuth();
  const toast = useToast();
  const owner = user?.admin_level === 'owner';
  const [pay, setPay] = useState<AdminPayouts | null>(null);
  const [fee, setFee] = useState<number | null>(null);
  const [savedFee, setSavedFee] = useState<number | null>(null);
  const [people, setPeople] = useState<AdminPerson[]>([]);
  const [log, setLog] = useState<AdminActivity[]>([]);
  const [showAll, setShowAll] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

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

  const mark = (ownerId: string, name: string, cents: number, sent: boolean) => {
    if (!pay) return;
    const go = async () => {
      setBusy(ownerId);
      try {
        const p = await api.admin.markPayout(ownerId, pay.payday, sent);
        haptic.success();
        smooth();
        setPay(p);
        setLog(await api.admin.activity(40));
      } catch (e) {
        dialog('Could not save', errorMessage(e));
      } finally {
        setBusy(null);
      }
    };
    if (!sent) return go();
    dialog(
      `Mark ${usd(cents)} to ${name} as sent?`,
      pay.test_mode
        ? 'Test mode: no money moves. This only records it as paid.'
        : 'Only do this after the money has left through the payment partner. The business sees it as paid.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Mark sent', onPress: go },
      ],
    );
  };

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
    <Screen padTop={false}>
      <AdminHeader title="More" sub="Payouts, fee, admins and activity" />
      <View style={{ padding: 20, gap: 16 }}>
        {error && !pay ? <ErrorState message={error} onRetry={load} /> : null}
        {loading ? <Skeleton style={{ height: 240 }} /> : null}

        {pay ? (
          <FadeIn>
            <Card style={{ padding: 16, gap: 8 }}>
              <View style={styles.between}>
                <T size={16} weight="700" style={{ flex: 1 }}>
                  Payouts · {day(pay.payday)}
                </T>
                <T size={13} weight="700" color={C.green}>
                  {pay.items.length === 0 ? 'Nothing due' : pay.due_cents ? `${usd(pay.due_cents)} to send` : '✓ All sent'}
                </T>
              </View>
              {pay.items.length === 0 ? (
                <T size={13} color={C.muted}>
                  No business earned money for this payout day yet.
                </T>
              ) : (
                pay.items.map((p) => (
                  <View key={p.owner_id} style={styles.payRow}>
                    <View style={{ flex: 1, gap: 1 }}>
                      <T size={14} weight="700" lines={1}>
                        {p.name}
                      </T>
                      <T size={12} color={p.to.startsWith('No') ? C.redDark : C.faint}>
                        {p.to}
                      </T>
                    </View>
                    <T size={14} weight="700">
                      {usd(p.cents)}
                    </T>
                    <PressableScale
                      onPress={() => mark(p.owner_id, p.name, p.cents, !p.sent)}
                      disabled={busy === p.owner_id}
                      accessibilityRole="button"
                      accessibilityLabel={p.sent ? `Sent to ${p.name}. Tap to undo` : `Mark payout to ${p.name} as sent`}
                      style={[styles.send, p.sent ? styles.sent : null]}
                    >
                      <T size={11} weight="700" color={p.sent ? '#14532D' : '#FFFFFF'}>
                        {p.sent ? '✓ Sent' : 'Send'}
                      </T>
                    </PressableScale>
                  </View>
                ))
              )}
              <T size={12} color={C.faint}>
                {pay.test_mode
                  ? 'Test mode: no money moves. “Send” only records it.'
                  : 'Send the money through the payment partner first, then mark it here.'}
              </T>
            </Card>
          </FadeIn>
        ) : null}

        {fee != null ? (
          <FadeIn index={1}>
            <Card style={{ padding: 16, gap: 10 }}>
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
                  <T size={22} weight="700">
                    −
                  </T>
                </PressableScale>
                <T size={34} weight="700" style={{ flex: 1, textAlign: 'center' }}>
                  {fee / 100}%
                </T>
                <PressableScale
                  onPress={() => setFee((f) => Math.min(3000, (f ?? 0) + 100))}
                  disabled={!owner}
                  accessibilityRole="button"
                  accessibilityLabel="Raise fee"
                  style={styles.round}
                >
                  <T size={22} weight="700">
                    +
                  </T>
                </PressableScale>
              </View>
              <T size={12} color={C.muted}>
                On a $200 booking Romoa keeps ${example} and the place gets ${200 - example}.
                {owner ? '' : ' Only the owner can change it.'}
              </T>
              {owner && fee !== savedFee ? <SmallButton label="Save new fee" tone="blue" onPress={saveFee} /> : null}
            </Card>
          </FadeIn>
        ) : null}

        {people.length ? (
          <FadeIn index={2}>
            <Card style={{ padding: 16, gap: 10 }}>
              <T size={16} weight="700">
                Admins
              </T>
              {people.map((p) => (
                <View key={p.id} style={[styles.person, p.active ? null : { opacity: 0.5 }]}>
                  <View style={[styles.avatar, { backgroundColor: p.level === 'owner' ? C.ink : '#0E7490' }]}>
                    <T size={14} weight="700" color="#FFFFFF">
                      {p.name.slice(0, 1).toUpperCase()}
                    </T>
                  </View>
                  <View style={{ flex: 1 }}>
                    <T size={14} weight="700">
                      {p.name}
                      {p.me ? ' (you)' : ''}
                    </T>
                    <T size={12} color={C.faint} lines={1}>
                      {p.active ? (p.last_seen_at ? `Signed in ${when(p.last_seen_at).toLowerCase()}` : 'Never signed in') : 'Removed'}
                    </T>
                  </View>
                  <Tag label={p.level === 'owner' ? 'Owner' : 'Support'} bg={p.level === 'owner' ? '#E0E7FF' : '#F1F5F9'} ink={p.level === 'owner' ? '#3730A3' : '#475569'} />
                </View>
              ))}
              <View style={styles.hint}>
                <T size={12} color={C.muted}>
                  The owner adds admins on the server:{' '}
                  <T size={12} weight="700" color={C.ink} style={{ fontFamily: 'monospace' }}>
                    python -m app.make_admin email "Name"
                  </T>
                  . Each admin has their own password and gets an email code every time they sign in.
                </T>
              </View>
            </Card>
          </FadeIn>
        ) : null}

        {log.length ? (
          <FadeIn index={3}>
            <Card style={{ padding: 16, gap: 2 }}>
              <T size={16} weight="700" style={{ marginBottom: 6 }}>
                Activity log
              </T>
              {(showAll ? log : log.slice(0, 8)).map((l, i) => (
                <View key={`${l.at}${i}`} style={styles.logRow}>
                  <T size={13} style={{ flex: 1 }}>
                    {l.mine ? 'You' : l.who} · {l.text}
                  </T>
                  <T size={11} color={C.slate}>
                    {when(l.at)}
                  </T>
                </View>
              ))}
              {log.length > 8 ? (
                <PressableScale onPress={() => setShowAll((v) => !v)} accessibilityRole="button" style={{ paddingTop: 10 }}>
                  <T size={13} weight="700" color={C.primary}>
                    {showAll ? 'Show less' : `Show all ${log.length}`}
                  </T>
                </PressableScale>
              ) : null}
            </Card>
          </FadeIn>
        ) : null}

        <Card style={{ padding: 16, gap: 10 }}>
          <T size={16} weight="700">
            Your admin account
          </T>
          <T size={13} color={C.muted}>
            {user?.full_name} · {owner ? 'Owner' : 'Support'} · {user?.email}
          </T>
          <SmallButton label="Log out" tone="redGhost" icon="log-out-outline" onPress={logOut} />
        </Card>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  between: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  payRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8, borderTopWidth: 1, borderTopColor: '#F1F5F9' },
  send: { height: 32, paddingHorizontal: 12, borderRadius: 10, backgroundColor: C.primary, alignItems: 'center', justifyContent: 'center' },
  sent: { backgroundColor: '#DCFCE7' },
  feeRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  round: { width: 44, height: 44, borderRadius: 22, borderWidth: 1.5, borderColor: C.edge, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFFFFF' },
  person: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  avatar: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  hint: { padding: 12, borderRadius: 12, backgroundColor: '#F8FAFC' },
  logRow: { flexDirection: 'row', gap: 10, paddingVertical: 8, borderTopWidth: 1, borderTopColor: '#F1F5F9' },
});

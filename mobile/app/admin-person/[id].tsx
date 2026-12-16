import { useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AdminBack, AdminScreen, Avatar, Field, O, OButton, OCard, TONE, Tag } from '../../src/admin';
import { api, errorMessage } from '../../src/api';
import { dialog } from '../../src/dialog';
import type { AdminPersonDetail } from '../../src/types';
import { ErrorState, FadeIn, Skeleton, T, haptic, smooth, useToast } from '../../src/ui';

export default function Person() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const toast = useToast();
  const [p, setP] = useState<AdminPersonDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    try {
      setP(await api.admin.person(id));
    } catch (e) {
      setError(errorMessage(e));
    }
  }, [id]);
  useEffect(() => {
    load();
  }, [load]);

  const run = async (fn: () => Promise<AdminPersonDetail>, done: string) => {
    setBusy(true);
    try {
      const x = await fn();
      haptic.success();
      smooth();
      setP(x);
      setNote('');
      toast(done);
    } catch (e) {
      dialog("Couldn't do that", errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  if (!p) {
    return (
      <AdminScreen bottomSpace={40}>
        <AdminBack title="Account" />
        {error ? <ErrorState message={error} onRetry={load} /> : <Skeleton style={{ height: 240, margin: 20 }} />}
      </AdminScreen>
    );
  }

  const joined = new Date(p.created_at).toLocaleDateString('en-GB', { month: 'short', year: 'numeric' });
  const stats: [string, string][] =
    p.role === 'business'
      ? [
          [String(p.bookings), 'Bookings'],
          [String(p.places), 'Places'],
          [String(p.reports), 'Reports'],
          [String(p.disputes), 'Disputes'],
        ]
      : [
          [String(p.bookings), 'Bookings'],
          [String(p.trips), 'Trips'],
          [String(p.reports), 'Reports'],
          [String(p.disputes), 'Disputes'],
        ];

  return (
    <AdminScreen bottomSpace={40}>
      <AdminBack title={p.name} sub={`${p.role === 'business' ? 'Business owner' : 'Traveller'}${p.city ? ` · ${p.city}` : ''} · joined ${joined}`} />
      <View style={{ padding: 20, gap: 16 }}>
        <FadeIn>
          <OCard style={{ padding: 18, gap: 14 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <Avatar name={p.name} size={54} tone={p.suspended ? 'red' : p.role === 'business' ? 'amber' : 'blue'} />
              <View style={{ flex: 1, gap: 2 }}>
                <T size={14} weight="600" lines={1}>
                  {p.email}
                </T>
                <T size={13} color={O.muted}>
                  {p.phone || 'No phone'}
                  {p.business_name ? ` · ${p.business_name}` : ''}
                </T>
              </View>
              {p.suspended ? <Tag label="Suspended" tone="red" /> : null}
            </View>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              {stats.map(([v, l]) => (
                <View key={l} style={styles.stat}>
                  <T size={20} weight="700" style={{ fontWeight: '800' }}>
                    {v}
                  </T>
                  <T size={11} color={O.muted}>
                    {l}
                  </T>
                </View>
              ))}
            </View>
          </OCard>
        </FadeIn>
        <FadeIn index={1}>
          <OCard style={{ padding: 18, gap: 10 }}>
            <T size={16} weight="700">
              What we know
            </T>
            {p.signals.map((s, i) => (
              <View key={i} style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start' }}>
                <View style={[styles.dot, { backgroundColor: TONE[s.tone][0] }]} />
                <T size={14} style={{ flex: 1 }}>
                  {s.text}
                </T>
              </View>
            ))}
          </OCard>
        </FadeIn>
        <FadeIn index={2}>
          <OCard style={{ padding: 18, gap: 12 }}>
            {p.suspended ? (
              <>
                <T size={14} color={O.muted}>
                  Suspended · can't sign in or book until you lift it.
                </T>
                <OButton
                  tone="greenSoft"
                  label="Lift the suspension"
                  busy={busy}
                  onPress={() => run(() => api.admin.unsuspendPerson(p.id), `${p.name} can sign in again`)}
                />
              </>
            ) : (
              <>
                <Field label="MESSAGE TO THEM" value={note} onChangeText={setNote} multiline placeholder="What happened, in a sentence or two. They get it by email." />
                <View style={{ flexDirection: 'row', gap: 10 }}>
                  <OButton
                    flex={1}
                    tone="soft"
                    label="Send a warning"
                    disabled={note.trim().length < 2}
                    busy={busy}
                    onPress={() => run(() => api.admin.warnPerson(p.id, note.trim()), `Warning sent to ${p.name}`)}
                  />
                  <OButton
                    flex={1}
                    tone="redSoft"
                    label="Suspend"
                    disabled={note.trim().length < 2}
                    busy={busy}
                    onPress={() =>
                      dialog(
                        `Suspend ${p.name}?`,
                        p.role === 'business'
                          ? "They can't sign in, and their live places are hidden from travellers."
                          : "They can't sign in or book until you lift it.",
                        [
                          { text: 'Cancel', style: 'cancel' },
                          { text: 'Suspend', style: 'destructive', onPress: () => run(() => api.admin.suspendPerson(p.id, note.trim()), `${p.name} is suspended`) },
                        ],
                      )
                    }
                  />
                </View>
              </>
            )}
          </OCard>
        </FadeIn>
      </View>
    </AdminScreen>
  );
}

const styles = StyleSheet.create({
  stat: { flex: 1, padding: 10, borderRadius: 14, backgroundColor: O.fill, gap: 1 },
  dot: { width: 10, height: 10, borderRadius: 5, marginTop: 5 },
});

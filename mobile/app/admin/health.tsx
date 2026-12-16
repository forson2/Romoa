import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AdminBack, AdminScreen, Bar, Empty, Field, O, OButton, OCard, OSeg, TONE, Tag, scoreTone, when } from '../../src/admin';
import { api, errorMessage } from '../../src/api';
import { dialog } from '../../src/dialog';
import { KIND } from '../../src/format';
import type { AdminHealth } from '../../src/types';
import { ErrorState, FadeIn, PressableScale, Skeleton, T, haptic, smooth, useToast } from '../../src/ui';

type Tab = 'low' | 'hidden' | 'all';

export default function Health() {
  const toast = useToast();
  const [tab, setTab] = useState<Tab>('low');
  const [data, setData] = useState<AdminHealth | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async (t: Tab) => {
    setError(null);
    try {
      const h = await api.admin.health(t);
      smooth();
      setData(h);
    } catch (e) {
      setError(errorMessage(e));
    }
  }, []);
  useFocusEffect(
    useCallback(() => {
      load(tab);
    }, [load, tab]),
  );

  const act = async (fn: () => Promise<unknown>, done: string) => {
    setBusy(true);
    try {
      await fn();
      haptic.success();
      toast(done);
      setNote('');
      await load(tab);
    } catch (e) {
      dialog("Couldn't do that", errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const maxBand = data ? Math.max(1, ...data.bands.map((b) => b.n)) : 1;
  const BAND = [O.red, '#EE8A6A', '#F5C451', '#86B3F9', O.green];

  return (
    <AdminScreen>
      <AdminBack
        title="Place health"
        sub="One score from answer speed, cancellations, reviews and reports"
        onBack={() => router.navigate('/admin/businesses' as never)}
      />
      <View style={{ padding: 20, gap: 16 }}>
        {data ? (
          <FadeIn>
            <OCard style={{ padding: 18, gap: 12 }}>
              <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
                <T size={40} weight="700" style={{ fontWeight: '800', lineHeight: 46 }}>
                  {data.average ?? '–'}
                </T>
                <T size={13} color={O.muted} style={{ flex: 1 }}>
                  average across {data.live} live {data.live === 1 ? 'place' : 'places'}
                </T>
              </View>
              <View style={styles.bands} accessibilityLabel={data.bands.map((b) => `${b.label}: ${b.n}`).join(', ')}>
                {data.bands.map((b, i) => (
                  <View key={b.label} style={{ flex: 1, alignItems: 'center', gap: 4 }}>
                    <T size={11} weight="700" color={O.muted}>
                      {b.n || ''}
                    </T>
                    <View style={{ width: '70%', height: Math.max(4, Math.round((b.n / maxBand) * 60)), borderRadius: 6, backgroundColor: BAND[i] }} />
                    <T size={10} color={O.muted}>
                      {b.label}
                    </T>
                  </View>
                ))}
              </View>
            </OCard>
          </FadeIn>
        ) : null}

        <OSeg
          options={[
            { key: 'low', label: 'Needs a look' },
            { key: 'hidden', label: 'Hidden' },
            { key: 'all', label: 'All' },
          ]}
          value={tab}
          onChange={(t) => {
            setTab(t);
            setOpen(null);
            load(t);
          }}
        />

        {error && !data ? (
          <ErrorState message={error} onRetry={() => load(tab)} />
        ) : !data ? (
          <Skeleton style={{ height: 200 }} />
        ) : data.items.length === 0 ? (
          <Empty icon="checkmark-circle" text={tab === 'low' ? 'Every live place scores 70 or more.' : 'No hidden places.'} />
        ) : (
          data.items.map((p, i) => {
            const isOpen = open === p.id;
            const [ink, bg] = TONE[scoreTone(p.score)];
            return (
              <FadeIn key={p.id} index={i}>
                <OCard style={{ padding: 16, gap: 12 }}>
                  <PressableScale
                    onPress={() => {
                      smooth();
                      setOpen(isOpen ? null : p.id);
                      setNote('');
                    }}
                    scaleTo={0.99}
                    accessibilityRole="button"
                    accessibilityState={{ expanded: isOpen }}
                    accessibilityLabel={`${p.name}, score ${p.score}`}
                    style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}
                  >
                    <View style={[styles.score, { backgroundColor: bg }]}>
                      <T size={18} weight="700" color={ink} style={{ fontWeight: '800' }}>
                        {p.score}
                      </T>
                    </View>
                    <View style={{ flex: 1, gap: 2 }}>
                      <T size={15} weight="700" lines={1}>
                        {p.name}
                      </T>
                      <T size={12} color={O.muted} lines={1}>
                        {KIND[p.kind] ?? p.kind}
                        {p.city ? ` · ${p.city}` : ''} · {p.why}
                      </T>
                    </View>
                    {p.status === 'suspended' ? <Tag label="Hidden" tone="red" /> : null}
                  </PressableScale>
                  {isOpen ? (
                    <View style={{ gap: 12 }}>
                      {p.parts.map((x) => (
                        <View key={x.label} style={{ gap: 4 }}>
                          <View style={{ flexDirection: 'row' }}>
                            <T size={13} weight="600" style={{ flex: 1 }}>
                              {x.label} <T size={12} color={O.muted}>· counts {x.weight}%</T>
                            </T>
                            <T size={12} color={O.muted}>
                              {x.note}
                            </T>
                          </View>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                            <Bar pct={x.score} color={TONE[scoreTone(x.score)][0]} />
                            <T size={13} weight="700" style={{ width: 28, textAlign: 'right' }}>
                              {x.score}
                            </T>
                          </View>
                        </View>
                      ))}
                      <View style={styles.tip}>
                        <T size={12} weight="700" color={O.blue}>
                          What would lift it most
                        </T>
                        <T size={13}>{p.tip}</T>
                      </View>
                      {p.warned_at ? (
                        <T size={12} color={O.amber} weight="600">
                          Warning sent {when(p.warned_at).toLowerCase()}
                        </T>
                      ) : null}
                      {p.status === 'verified' ? (
                        <>
                          <Field
                            label="NOTE TO THE OWNER"
                            value={note}
                            onChangeText={setNote}
                            multiline
                            placeholder={`What ${p.name} should fix, in a sentence or two.`}
                          />
                          <View style={{ flexDirection: 'row', gap: 10 }}>
                            <OButton
                              flex={1}
                              tone="soft"
                              label="Send a warning"
                              disabled={note.trim().length < 2}
                              busy={busy}
                              onPress={() => act(() => api.admin.warnPlace(p.id, note.trim()), `Warning sent to ${p.name}`)}
                            />
                            <OButton
                              flex={1}
                              tone="redSoft"
                              label="Hide it"
                              busy={busy}
                              onPress={() =>
                                dialog(`Hide ${p.name}?`, 'Travellers stop seeing it. Bookings already made are not affected.', [
                                  { text: 'Cancel', style: 'cancel' },
                                  {
                                    text: 'Hide',
                                    style: 'destructive',
                                    onPress: () => act(() => api.admin.suspend(p.id, note.trim() || 'Low place health score'), `${p.name} is hidden`),
                                  },
                                ])
                              }
                            />
                          </View>
                        </>
                      ) : (
                        <OButton
                          tone="greenSoft"
                          label="Make it live again"
                          busy={busy}
                          onPress={() => act(() => api.admin.approve(p.id, false), `${p.name} is live again`)}
                        />
                      )}
                    </View>
                  ) : null}
                </OCard>
              </FadeIn>
            );
          })
        )}
      </View>
    </AdminScreen>
  );
}

const styles = StyleSheet.create({
  bands: { flexDirection: 'row', alignItems: 'flex-end', height: 96 },
  score: { width: 50, height: 50, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  tip: { padding: 12, borderRadius: 14, backgroundColor: O.blueBg, gap: 3 },
});

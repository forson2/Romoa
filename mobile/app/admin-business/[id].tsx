import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Image, Modal, Pressable, ScrollView, StyleSheet, Switch, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AdminHeader, AdminScreen, O, OCard, SmallButton, Tag } from '../../src/admin';
import { api, errorMessage, mediaUrl } from '../../src/api';
import { dialog } from '../../src/dialog';
import { KIND, needInfo } from '../../src/format';
import type { AdminBizDetail } from '../../src/types';
import { C, ErrorState, FadeIn, Loading, PressableScale, T, haptic, smooth, useToast } from '../../src/ui';

const DOCS: { kind: 'reg' | 'id' | 'tax'; label: string; sub: string }[] = [
  { kind: 'reg', label: 'Business registration', sub: 'Business permit or certificate' },
  { kind: 'id', label: 'Owner ID', sub: 'National ID or passport' },
  { kind: 'tax', label: 'Tax PIN', sub: 'KRA PIN certificate or similar' },
];
const FIXES = ['Clearer ID photo', 'Add 3 real photos', 'Tax PIN missing', 'Needs not believable', 'Wrong location'];
const SUSPEND_WHY = ['Many complaints', 'Asked guests to pay outside Romoa', 'Photos are fake', 'Owner asked us to'];
const STATUS = {
  pending_review: { label: 'Waiting', bg: '#FEF3C7', ink: '#92400E' },
  verified: { label: 'Live', bg: '#DCFCE7', ink: '#14532D' },
  suspended: { label: 'Suspended', bg: '#FEE2E2', ink: '#991B1B' },
  draft: { label: 'Sent back', bg: '#F1F5F9', ink: '#475569' },
};

export default function AdminBusiness() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const toast = useToast();
  const insets = useSafeAreaInsets();
  const [b, setB] = useState<AdminBizDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState<Record<string, boolean>>({});
  const [needsChecked, setNeedsChecked] = useState(false);
  const [mode, setMode] = useState<'none' | 'ask' | 'suspend'>('none');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [zoom, setZoom] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const d = await api.admin.business(id);
      smooth();
      setB(d);
      setNeedsChecked(d.needs_verified);
    } catch (e) {
      setError(errorMessage(e));
    }
  }, [id]);
  useEffect(() => {
    load();
  }, [load]);

  const back = () => (router.canGoBack() ? router.back() : router.replace('/admin/businesses' as never));

  const act = async (run: () => Promise<AdminBizDetail>, done: string) => {
    setBusy(true);
    try {
      const d = await run();
      haptic.success();
      smooth();
      setB(d);
      setMode('none');
      setNote('');
      toast(done);
    } catch (e) {
      dialog('Could not save', errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  if (!b) {
    return (
      <View style={{ flex: 1, backgroundColor: O.bg }}>
        <AdminHeader title="Business" onBack={back} />
        {error ? <ErrorState message={error} onRetry={load} /> : <Loading />}
      </View>
    );
  }

  const uploaded = DOCS.filter((d) => b.docs.some((x) => x.kind === d.kind));
  const allTicked = uploaded.length > 0 && uploaded.every((d) => ok[d.kind]);
  const waiting = b.status === 'pending_review';
  const st = STATUS[b.status];

  const approve = () => {
    const missing = [
      ...DOCS.filter((d) => !b.docs.some((x) => x.kind === d.kind)).map((d) => d.label),
      ...(b.photo_count < 3 ? [`photos (${b.photo_count} of 3)`] : []),
    ];
    const run = () =>
      act(() => api.admin.approve(b.id, needsChecked), b.status === 'suspended' ? `${b.name} is live again` : `${b.name} is live`);
    if (b.status === 'pending_review' && missing.length) {
      dialog('Approve with things missing?', `Missing: ${missing.join(', ')}. You can also ask them to add these first.`, [
        { text: 'Go back', style: 'cancel' },
        { text: 'Approve anyway', onPress: run },
      ]);
    } else run();
  };

  const sendBack = () => {
    if (note.trim().length < 2) return;
    act(() => api.admin.askChanges(b.id, note.trim()), 'Sent back to the owner');
  };

  const suspend = () => {
    if (note.trim().length < 2) return;
    dialog(`Suspend ${b.name}?`, 'Travellers stop seeing it at once. Bookings already made stay. The owner gets an email.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Suspend', style: 'destructive', onPress: () => act(() => api.admin.suspend(b.id, note.trim()), `${b.name} is suspended`) },
    ]);
  };

  return (
    <View style={{ flex: 1, backgroundColor: O.bg }}>
      <AdminScreen bottomSpace={40}>
        <AdminHeader title={b.name} sub={`${KIND[b.kind] ?? b.kind} · ${b.city ?? 'No city'}`} onBack={back} right={<Tag label={st.label} bg={st.bg} ink={st.ink} />} />
        <View style={{ padding: 20, gap: 14 }}>
          {b.status === 'draft' && b.review_note ? (
            <View style={styles.amber}>
              <T size={13} weight="700" color="#78350F">
                Sent back to the owner
              </T>
              <T size={13} color="#78350F">
                “{b.review_note}”. It comes back here when they send it again.
              </T>
            </View>
          ) : null}

          <FadeIn>
            <OCard style={{ padding: 16, gap: 8 }}>
              <Line label="Owner" value={`${b.owner_name} · ${b.owner_email}`} />
              {b.phone ? <Line label="Phone" value={b.phone} /> : null}
              {b.address ? <Line label="Address" value={b.address} /> : null}
              <Line label="Payout details" value={b.payout_set ? 'Added' : 'Not added yet'} />
              <Line label="Bookings · reports" value={`${b.bookings} · ${b.reports}`} />
              {b.about ? (
                <T size={13} color={C.body} style={{ marginTop: 4 }}>
                  {b.about}
                </T>
              ) : null}
            </OCard>
          </FadeIn>

          <FadeIn index={1}>
            <OCard style={{ padding: 16, gap: 10 }}>
              <T size={15} weight="700">
                Documents
              </T>
              {DOCS.map((d) => {
                const doc = b.docs.find((x) => x.kind === d.kind);
                const on = !!ok[d.kind];
                return (
                  <View key={d.kind} style={styles.doc}>
                    {doc ? (
                      <Pressable onPress={() => setZoom(mediaUrl(doc.url))} accessibilityRole="imagebutton" accessibilityLabel={`Open ${d.label}`}>
                        <Image source={{ uri: mediaUrl(doc.url) }} style={styles.thumb} />
                      </Pressable>
                    ) : (
                      <View style={[styles.thumb, styles.missing]}>
                        <Ionicons name="document-outline" size={20} color={C.slate} />
                      </View>
                    )}
                    <View style={{ flex: 1, gap: 1 }}>
                      <T size={14} weight="700">
                        {d.label}
                      </T>
                      <T size={12} color={doc ? C.faint : C.redDark}>
                        {doc ? d.sub : 'Not uploaded'}
                      </T>
                    </View>
                    {doc && waiting ? (
                      <PressableScale
                        onPress={() => setOk((m) => ({ ...m, [d.kind]: !on }))}
                        accessibilityRole="checkbox"
                        accessibilityState={{ checked: on }}
                        accessibilityLabel={`${d.label} looks OK`}
                        style={[styles.tick, on ? styles.tickOn : null]}
                      >
                        <T size={12} weight="700" color={on ? '#14532D' : C.ink}>
                          {on ? '✓ OK' : 'Looks OK?'}
                        </T>
                      </PressableScale>
                    ) : null}
                  </View>
                );
              })}
            </OCard>
          </FadeIn>

          <FadeIn index={2}>
            <OCard style={{ padding: 16, gap: 10 }}>
              <T size={15} weight="700">
                Photos · {b.photo_count}
                {b.photo_count < 3 ? ' (3 needed)' : ''}
              </T>
              {b.photos.length ? (
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                  {b.photos.map((p) => (
                    <Pressable key={p} onPress={() => setZoom(mediaUrl(p))} accessibilityRole="imagebutton" accessibilityLabel="Open photo">
                      <Image source={{ uri: mediaUrl(p) }} style={styles.photo} />
                    </Pressable>
                  ))}
                </ScrollView>
              ) : (
                <T size={13} color={C.muted}>
                  No photos yet.
                </T>
              )}

              <T size={15} weight="700" style={{ marginTop: 6 }}>
                Needs they say they meet
              </T>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                {b.needs_supported.length ? (
                  b.needs_supported.map((n) => (
                    <View key={n} style={styles.need}>
                      <T size={12} weight="700" color={C.primary}>
                        {needInfo(n).label}
                      </T>
                    </View>
                  ))
                ) : (
                  <T size={13} color={C.muted}>
                    None
                  </T>
                )}
              </View>
              {b.needs_supported.length && b.status !== 'draft' ? (
                <View style={styles.switchRow}>
                  <View style={{ flex: 1 }}>
                    <T size={14} weight="700">
                      Needs checked by Romoa
                    </T>
                    <T size={12} color={C.faint}>
                      Shows “✓ Checked” next to their needs
                    </T>
                  </View>
                  <Switch
                    value={needsChecked}
                    onValueChange={setNeedsChecked}
                    disabled={!waiting && b.status !== 'suspended'}
                    trackColor={{ true: C.green, false: C.edge }}
                    accessibilityLabel="Needs checked by Romoa"
                  />
                </View>
              ) : null}
            </OCard>
          </FadeIn>

          {mode !== 'none' ? (
            <FadeIn>
              <View style={mode === 'ask' ? styles.amber : styles.redBox}>
                <T size={13} weight="700" color={mode === 'ask' ? '#78350F' : '#991B1B'}>
                  {mode === 'ask' ? 'What should they fix?' : 'Why suspend?'}
                </T>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                  {(mode === 'ask' ? FIXES : SUSPEND_WHY).map((f) => (
                    <PressableScale key={f} onPress={() => setNote(f)} accessibilityRole="button" style={[styles.chip, note === f ? styles.chipOn : null]}>
                      <T size={12} weight="700" color={note === f ? '#FFFFFF' : C.ink}>
                        {f}
                      </T>
                    </PressableScale>
                  ))}
                </View>
                <TextInput
                  value={note}
                  onChangeText={setNote}
                  placeholder="Or write it in your own words"
                  placeholderTextColor={C.slate}
                  maxLength={300}
                  multiline
                  style={styles.input}
                  accessibilityLabel={mode === 'ask' ? 'What to fix' : 'Reason'}
                />
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <SmallButton label="Cancel" onPress={() => setMode('none')} flex />
                  <SmallButton
                    label={mode === 'ask' ? 'Send to owner' : 'Suspend'}
                    tone={mode === 'ask' ? 'blue' : 'red'}
                    onPress={mode === 'ask' ? sendBack : suspend}
                    disabled={busy || note.trim().length < 2}
                    flex
                  />
                </View>
              </View>
            </FadeIn>
          ) : null}
        </View>
      </AdminScreen>

      {mode === 'none' && b.status !== 'draft' ? (
        <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, 12) }]}>
          {waiting ? (
            <>
              <SmallButton label="Ask for changes" onPress={() => setMode('ask')} flex />
              <SmallButton
                label={allTicked || uploaded.length === 0 ? '✓ Approve & go live' : 'Tick each document'}
                tone="green"
                onPress={approve}
                disabled={busy || (!allTicked && uploaded.length > 0)}
                flex
              />
            </>
          ) : b.status === 'verified' ? (
            <SmallButton label="Suspend · hide from travellers" tone="redGhost" icon="pause-circle-outline" onPress={() => setMode('suspend')} flex />
          ) : (
            <SmallButton label="Make live again" tone="green" icon="play-circle-outline" onPress={approve} disabled={busy} flex />
          )}
        </View>
      ) : null}

      <Modal visible={!!zoom} transparent animationType="fade" onRequestClose={() => setZoom(null)}>
        <Pressable style={styles.zoom} onPress={() => setZoom(null)} accessibilityLabel="Close">
          {zoom ? <Image source={{ uri: zoom }} style={{ width: '100%', height: '80%' }} resizeMode="contain" /> : null}
        </Pressable>
      </Modal>
    </View>
  );
}

function Line({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ flexDirection: 'row', gap: 10 }}>
      <T size={13} color={C.faint} style={{ width: 120 }}>
        {label}
      </T>
      <T size={13} weight="600" style={{ flex: 1 }}>
        {value}
      </T>
    </View>
  );
}

const styles = StyleSheet.create({
  doc: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, borderRadius: 14, backgroundColor: '#F8FAFC' },
  thumb: { width: 46, height: 46, borderRadius: 10, backgroundColor: '#E2E8F0' },
  missing: { alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderStyle: 'dashed', borderColor: C.edge, backgroundColor: '#FFFFFF' },
  tick: { minHeight: 34, paddingHorizontal: 12, borderRadius: 10, borderWidth: 1.5, borderColor: C.edge, backgroundColor: '#FFFFFF', justifyContent: 'center' },
  tickOn: { borderColor: '#BBF7D0', backgroundColor: '#DCFCE7' },
  photo: { width: 110, height: 80, borderRadius: 12, backgroundColor: '#E2E8F0' },
  need: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 12, backgroundColor: '#EFF6FF' },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 6 },
  amber: { padding: 14, borderRadius: 16, backgroundColor: '#FFFBEB', borderWidth: 1, borderColor: '#FDE68A', gap: 10 },
  redBox: { padding: 14, borderRadius: 16, backgroundColor: '#FEF2F2', borderWidth: 1, borderColor: '#FECACA', gap: 10 },
  chip: { minHeight: 32, paddingHorizontal: 10, borderRadius: 16, borderWidth: 1.5, borderColor: '#FCD34D', backgroundColor: '#FFFFFF', justifyContent: 'center' },
  chipOn: { backgroundColor: C.ink, borderColor: C.ink },
  input: { minHeight: 60, padding: 12, borderRadius: 12, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: C.line, fontSize: 14, color: C.ink, textAlignVertical: 'top' },
  bar: { flexDirection: 'row', gap: 8, paddingHorizontal: 20, paddingTop: 12, backgroundColor: '#FFFFFF', borderTopWidth: 1, borderTopColor: C.line },
  zoom: { flex: 1, backgroundColor: 'rgba(15,23,42,0.92)', alignItems: 'center', justifyContent: 'center', padding: 16 },
});

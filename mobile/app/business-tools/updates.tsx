import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { api, errorMessage } from '../../src/api';
import { Chipish, ListingPicker, Switch, ToolHeader, box, useListing } from '../../src/toolsKit';
import type { BizUpdate, UpdateKind } from '../../src/types';
import { Button, C, ErrorState, FadeIn, PressableScale, Screen, Skeleton, T, haptic, useToast } from '../../src/ui';

const KINDS: { key: Exclude<UpdateKind, 'full'>; icon: string; label: string; sample: string }[] = [
  { key: 'news', icon: '📰', label: 'News', sample: 'We now have a new family room with two bunk beds and a sea view.' },
  { key: 'event', icon: '🎉', label: 'Event', sample: 'Live music by the pool every Friday evening this month.' },
  { key: 'offer', icon: '🏷️', label: 'Offer', sample: 'Stay 3 nights next month and get a free airport pickup.' },
  { key: 'closed', icon: '🔧', label: 'Closed', sample: 'The pool is closed for repairs for a few days. Everything else is open.' },
];
const ICON: Record<UpdateKind, string> = { news: '📰', event: '🎉', offer: '🏷️', closed: '🔧', full: '🔴' };
const SPANS = [7, 14, 30];

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const addDays = (s: string, n: number) => {
  const d = new Date(`${s}T00:00:00`);
  d.setDate(d.getDate() + n);
  return iso(d);
};
const nice = (s: string) => new Date(`${s}T00:00:00`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });

export default function BizUpdates() {
  const toast = useToast();
  const { listings, id, setId, error: listError } = useListing();
  const [items, setItems] = useState<BizUpdate[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const today = iso(new Date());
  const [fullOpen, setFullOpen] = useState(false);
  const [from, setFrom] = useState(today);
  const [to, setTo] = useState(addDays(today, 3));
  const [kind, setKind] = useState<(typeof KINDS)[number]['key']>('news');
  const [text, setText] = useState(KINDS[0].sample);
  const [span, setSpan] = useState(14);
  const [notify, setNotify] = useState(true);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (!id) return;
    setError(null);
    try {
      setItems(await api.biz.updates(id));
    } catch (e) {
      setError(errorMessage(e));
    }
  }, [id]);
  useEffect(() => {
    load();
  }, [load]);

  const liveFull = (items ?? []).filter((u) => u.kind === 'full' && u.live);

  const markFull = async () => {
    if (!id) return;
    setBusy(true);
    try {
      await api.biz.postUpdate(id, { kind: 'full', body: `We're fully booked from ${nice(from)} to ${nice(to)}.`, days: 1, notify: false, full_from: from, full_to: to });
      haptic.success();
      setFullOpen(false);
      toast('Marked fully booked');
      load();
    } catch (e) {
      toast(errorMessage(e), 'error');
    } finally {
      setBusy(false);
    }
  };
  const end = async (u: BizUpdate) => {
    try {
      await api.biz.endUpdate(u.id);
      load();
    } catch (e) {
      toast(errorMessage(e), 'error');
    }
  };
  const post = async () => {
    if (!id) return;
    setBusy(true);
    try {
      await api.biz.postUpdate(id, { kind, body: text.trim(), days: span, notify });
      haptic.success();
      toast(notify ? 'Posted, and sent to people who saved you' : 'Posted on your stay page');
      load();
    } catch (e) {
      toast(errorMessage(e), 'error');
    } finally {
      setBusy(false);
    }
  };

  const k = KINDS.find((x) => x.key === kind)!;
  const err = listError || error;

  return (
    <Screen bottomSpace={60}>
      <View style={styles.pad}>
        <ToolHeader title="Updates" sub="Tell travellers what is new. Updates show on your stay page and can go to people who saved you." />
        <ListingPicker listings={listings} id={id} onPick={setId} />
        {err ? (
          <ErrorState message={err} onRetry={load} />
        ) : !items ? (
          <Skeleton style={{ height: 360 }} />
        ) : (
          <>
            <FadeIn style={box}>
              <View style={styles.row}>
                <View style={{ flex: 1 }}>
                  <T weight="700">We're fully booked</T>
                  <T size={13} color={C.muted}>
                    Travellers see it before they try to book, with your next free night.
                  </T>
                </View>
                <Switch
                  on={liveFull.length > 0 || fullOpen}
                  onChange={(v) => {
                    if (v) setFullOpen(true);
                    else {
                      setFullOpen(false);
                      liveFull.forEach(end);
                    }
                  }}
                  label="We're fully booked"
                />
              </View>
              {liveFull.map((u) => (
                <View key={u.id} style={styles.fullRow}>
                  <T size={13} weight="700" color={C.redDark} style={{ flex: 1 }}>
                    🔴 Fully booked {u.full_from && u.full_to ? `${nice(u.full_from)} – ${nice(u.full_to)}` : ''}
                  </T>
                  <PressableScale onPress={() => end(u)} accessibilityRole="button">
                    <T size={13} weight="700" color={C.primary}>
                      End
                    </T>
                  </PressableScale>
                </View>
              ))}
              {fullOpen ? (
                <View style={{ gap: 10 }}>
                  <DateRow label="From" value={from} min={today} onChange={(v) => { setFrom(v); if (v > to) setTo(v); }} />
                  <DateRow label="To (last night)" value={to} min={from} onChange={setTo} />
                  <T size={12} color={C.faint}>
                    New bookings can't be made on these nights. Bookings you already have stay as they are.
                  </T>
                  <Button title="Mark fully booked" onPress={markFull} loading={busy} kind="danger" />
                </View>
              ) : null}
            </FadeIn>

            <FadeIn index={1} style={box}>
              <T weight="700">New update</T>
              <View style={styles.wrap}>
                {KINDS.map((x) => (
                  <Chipish
                    key={x.key}
                    label={`${x.icon} ${x.label}`}
                    on={kind === x.key}
                    onPress={() => {
                      setKind(x.key);
                      if (KINDS.some((y) => y.sample === text) || !text.trim()) setText(x.sample);
                    }}
                  />
                ))}
              </View>
              <TextInput
                value={text}
                onChangeText={setText}
                multiline
                maxLength={400}
                accessibilityLabel="Your update"
                placeholder="What do you want travellers to know?"
                placeholderTextColor={C.slate}
                style={styles.input}
              />
              <T size={13} weight="700">
                Show it for
              </T>
              <View style={styles.wrap}>
                {SPANS.map((d) => (
                  <Chipish key={d} label={d === 7 ? '1 week' : d === 14 ? '2 weeks' : '1 month'} on={span === d} onPress={() => setSpan(d)} />
                ))}
              </View>
              <View style={styles.row}>
                <View style={{ flex: 1 }}>
                  <T size={14} weight="700">
                    Also send to travellers who saved you
                  </T>
                  <T size={12} color={C.faint}>
                    They get it as a notification
                  </T>
                </View>
                <Switch on={notify} onChange={setNotify} label="Send to travellers who saved you" />
              </View>
              <View style={[styles.banner, { backgroundColor: C.soft }]}>
                <T size={18}>{k.icon}</T>
                <View style={{ flex: 1 }}>
                  <T size={13} weight="700" color="#1E3A8A">
                    {k.label} · preview on your stay page
                  </T>
                  <T size={12} color="#1E3A8A">
                    {text.trim() || '…'}
                  </T>
                </View>
              </View>
              <Button title="Post update" onPress={post} loading={busy} disabled={text.trim().length < 3} />
              <T size={12} color={C.faint}>
                Phone numbers, emails and links aren't allowed. Travellers book and pay in Romoa.
              </T>
            </FadeIn>

            <T size={19} weight="700">
              Your updates
            </T>
            {items.length === 0 ? (
              <T size={13} color={C.muted}>
                Nothing posted yet.
              </T>
            ) : (
              <View style={[box, { padding: 0, gap: 0, overflow: 'hidden' }]}>
                {items.map((u) => (
                  <View key={u.id} style={styles.item}>
                    <T size={20}>{ICON[u.kind]}</T>
                    <View style={{ flex: 1 }}>
                      <T size={14} weight="700" lines={2}>
                        {u.body}
                      </T>
                      <T size={12} color={C.faint}>
                        {nice(u.created_at.slice(0, 10))} · seen {u.seen} times{u.notify ? ' · sent to savers' : ''}
                      </T>
                    </View>
                    {u.live ? (
                      <PressableScale onPress={() => end(u)} accessibilityRole="button" accessibilityLabel="End this update" style={[styles.badge, { backgroundColor: C.greenSoft }]}>
                        <T size={11} weight="700" color="#14532D">
                          Live · End
                        </T>
                      </PressableScale>
                    ) : (
                      <View style={[styles.badge, { backgroundColor: '#F1F5F9' }]}>
                        <T size={11} weight="700" color={C.muted}>
                          Ended
                        </T>
                      </View>
                    )}
                  </View>
                ))}
              </View>
            )}
          </>
        )}
      </View>
    </Screen>
  );
}

function DateRow({ label, value, min, onChange }: { label: string; value: string; min: string; onChange: (v: string) => void }) {
  return (
    <View style={styles.row}>
      <T size={14} weight="700" style={{ flex: 1 }}>
        {label}
      </T>
      <PressableScale onPress={() => value > min && onChange(addDays(value, -1))} disabled={value <= min} haptic={false} accessibilityLabel={`${label}: one day earlier`} style={styles.dayBtn}>
        <T size={18}>‹</T>
      </PressableScale>
      <T size={14} weight="700" style={{ width: 110, textAlign: 'center' }}>
        {nice(value)}
      </T>
      <PressableScale onPress={() => onChange(addDays(value, 1))} haptic={false} accessibilityLabel={`${label}: one day later`} style={styles.dayBtn}>
        <T size={18}>›</T>
      </PressableScale>
    </View>
  );
}

const styles = StyleSheet.create({
  pad: { paddingHorizontal: 20, gap: 16 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  input: { minHeight: 84, padding: 12, borderRadius: 14, borderWidth: 1.5, borderColor: C.edge, fontSize: 14, color: C.ink, textAlignVertical: 'top' },
  banner: { flexDirection: 'row', gap: 10, padding: 12, borderRadius: 14 },
  fullRow: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 10, borderRadius: 12, backgroundColor: C.redSoft },
  item: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderBottomWidth: 1, borderBottomColor: '#F1F5F9' },
  badge: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8 },
  dayBtn: { width: 36, height: 36, borderRadius: 18, borderWidth: 1.5, borderColor: C.edge, alignItems: 'center', justifyContent: 'center' },
});

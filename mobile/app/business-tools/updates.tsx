import { Ionicons } from '@expo/vector-icons';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { api, errorMessage } from '../../src/api';
import { H as C } from '../../src/host';
import { AMBER, BackRow, HAIR, HButton, HCard, HChip, HField, INK3, KeyboardPage, Label, hostPad } from '../../src/hostKit';
import { HostTabs } from '../../src/HostTabs';
import { ListingPicker, useListing } from '../../src/toolsKit';
import type { BizUpdate, UpdateKind } from '../../src/types';
import { ErrorState, FadeIn, PressableScale, Screen, Skeleton, T, haptic, smooth, useToast } from '../../src/ui';

type Kind = 'closed' | 'offer' | 'news';
const LOOK: Record<Kind, { label: string; ink: string; bg: string; line: string }> = {
  closed: { label: 'Important', ink: '#7A4B00', bg: '#FFF4CC', line: '#FFD966' },
  offer: { label: 'Offer', ink: '#145C3C', bg: '#E3F3EA', line: '#CFE8DA' },
  news: { label: 'New', ink: '#0B5670', bg: '#E4F1F5', line: '#CFE4EC' },
};
const KINDS: Kind[] = ['closed', 'offer', 'news'];
const kindOf = (k: UpdateKind): Kind => (k === 'closed' || k === 'full' ? 'closed' : k === 'offer' ? 'offer' : 'news');
const SPANS: [number, string][] = [
  [1, '1 day'],
  [3, '3 days'],
  [7, '1 week'],
  [14, '2 weeks'],
];

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const addDays = (s: string, n: number) => {
  const d = new Date(`${s}T00:00:00`);
  d.setDate(d.getDate() + n);
  return iso(d);
};
const short = (s: string) => new Date(`${s.slice(0, 10)}T00:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
const daysTo = (s: string, today: string) => Math.round((new Date(`${s.slice(0, 10)}T00:00:00`).getTime() - new Date(`${today}T00:00:00`).getTime()) / 86_400_000);
const people = (n: number) => `${n.toLocaleString('en')} ${n === 1 ? 'traveller' : 'travellers'}`;

export default function BizUpdates() {
  const toast = useToast();
  const { listings, id, setId, error: listError, reload } = useListing();
  const scroll = useRef<ScrollView>(null);
  const today = iso(new Date());
  const [items, setItems] = useState<BizUpdate[] | null>(null);
  const [savers, setSavers] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [kind, setKind] = useState<Kind>('offer');
  const [text, setText] = useState('');
  const [span, setSpan] = useState(7);
  const [notify, setNotify] = useState(true);
  const [busy, setBusy] = useState(false);
  const [posted, setPosted] = useState<string | null>(null);
  // "Fully booked" also closes the nights, so it asks for dates.
  const [full, setFull] = useState<{ from: string; to: string } | null>(null);
  // The live update being rewritten; it ends when the new one is posted.
  const [editing, setEditing] = useState<BizUpdate | null>(null);

  const load = useCallback(async () => {
    if (!id) return;
    setError(null);
    try {
      const [list, s] = await Promise.all([api.biz.updates(id), api.biz.savers(id).catch(() => null)]);
      setItems(list);
      setSavers(s?.count ?? null);
    } catch (e) {
      setError(errorMessage(e));
    }
  }, [id]);
  useEffect(() => {
    load();
  }, [load]);

  const write = (k: Kind, days: number, words: string) => {
    haptic.select();
    smooth();
    setPosted(null);
    setFull(null);
    setKind(k);
    setSpan(days);
    setText(words);
  };
  const end = async (u: BizUpdate) => {
    try {
      await api.biz.endUpdate(u.id);
      toast('Ended. Travellers no longer see it.');
      load();
    } catch (e) {
      toast(errorMessage(e), 'error');
    }
  };
  const until = full ? full.to : addDays(today, span);
  const words = full ? `We are fully booked ${full.from === full.to ? `on ${short(full.from)}` : `from ${short(full.from)} to ${short(full.to)}`}.` : text.trim();
  const post = async () => {
    if (!id || words.length < 3) return;
    setBusy(true);
    try {
      await api.biz.postUpdate(id, full ? { kind: 'full', body: words, days: 1, notify: false, full_from: full.from, full_to: full.to } : { kind, body: words, days: span, notify });
      if (editing) await api.biz.endUpdate(editing.id).catch(() => undefined);
      haptic.success();
      smooth();
      setPosted(`Live until ${short(until)}${!full && notify && savers ? `. ${people(savers)} who saved you got it too.` : '.'}`);
      setText('');
      setFull(null);
      setEditing(null);
      load();
    } catch (e) {
      toast(errorMessage(e), 'error');
    } finally {
      setBusy(false);
    }
  };

  const live = (items ?? []).filter((u) => u.live);
  const ended = (items ?? []).filter((u) => !u.live).slice(0, 6);
  const look = LOOK[full ? 'closed' : kind];
  const err = listError || error;

  return (
    <KeyboardPage>
      <Screen background={C.page} bottomSpace={110} scrollRef={scroll}>
        <View style={hostPad}>
          <FadeIn>
            <BackRow title="Updates" />
          </FadeIn>
          <FadeIn index={1} style={{ gap: 4 }}>
            <T size={26} weight="700" style={{ letterSpacing: -0.6, lineHeight: 31 }}>
              Updates
            </T>
            <T size={14} color={C.body} style={{ lineHeight: 20 }}>
              Tell travellers what is happening. Everyone who opens your stay sees it before they book, for as long as you choose.
            </T>
          </FadeIn>
          <ListingPicker listings={listings} id={id} onPick={setId} />

          {err ? (
            <ErrorState message={err} onRetry={() => (listError ? reload() : load())} />
          ) : !items ? (
            <Skeleton style={{ height: 420, borderRadius: 14 }} />
          ) : (
            <>
              <FadeIn index={2} style={{ gap: 8 }}>
                <Label>Quick start</Label>
                <View style={{ flexDirection: 'row', gap: 6 }}>
                  {(
                    [
                      ['Fully booked', () => { haptic.select(); smooth(); setPosted(null); setFull({ from: today, to: today }); }],
                      ['Something closed', () => write('closed', 1, 'The spa is closed today for repairs. It opens again tomorrow.')],
                      ['New offer', () => write('offer', 7, 'Stay 3 nights or more and breakfast is free for kids under 12.')],
                    ] as [string, () => void][]
                  ).map(([l, go]) => (
                    <PressableScale key={l} onPress={go} haptic={false} accessibilityRole="button" outerStyle={{ flexGrow: 1 }} style={styles.quick}>
                      <T size={12.5} weight="600" lines={1}>
                        {l}
                      </T>
                    </PressableScale>
                  ))}
                </View>
              </FadeIn>

              <FadeIn index={3} style={{ gap: 8 }}>
                <Label right={editing ? 'Stop editing' : undefined} onRight={() => { setEditing(null); setText(''); }}>
                  {editing ? 'Edit update' : 'New update'}
                </Label>
                {posted ? (
                  <View style={styles.posted}>
                    <Ionicons name="checkmark" size={20} color={C.green} />
                    <T size={14} color="#145C3C" style={{ flex: 1, lineHeight: 20 }}>
                      <T size={14} weight="700" color="#145C3C">
                        Posted.
                      </T>{' '}
                      {posted}
                    </T>
                    <PressableScale onPress={() => { smooth(); setPosted(null); }} accessibilityRole="button" style={styles.again}>
                      <T size={13} weight="600" color="#145C3C">
                        New
                      </T>
                    </PressableScale>
                  </View>
                ) : (
                  <HCard style={{ paddingVertical: 14, gap: 12 }}>
                    {full ? (
                      <View style={{ gap: 10 }}>
                        <DateRow label="First night" value={full.from} min={today} onChange={(v) => setFull({ from: v, to: v > full.to ? v : full.to })} />
                        <DateRow label="Last night" value={full.to} min={full.from} onChange={(v) => setFull({ ...full, to: v })} />
                        <T size={12.5} color={INK3} style={{ lineHeight: 18 }}>
                          No new bookings on these nights. Bookings you already have stay as they are.
                        </T>
                      </View>
                    ) : (
                      <>
                        <View style={{ gap: 6 }}>
                          <Small>Type</Small>
                          <View style={styles.wrap}>
                            {KINDS.map((k) => (
                              <HChip key={k} small label={LOOK[k].label} on={kind === k} onPress={() => setKind(k)} />
                            ))}
                          </View>
                        </View>
                        <HField accessibilityLabel="Your update" value={text} onChangeText={setText} multiline maxLength={400} placeholder="What do you want travellers to know?" style={{ borderRadius: 10, paddingHorizontal: 12, paddingTop: 10, fontSize: 14.5 }} />
                        <View style={{ gap: 6 }}>
                          <Small>Show it for</Small>
                          <View style={styles.wrap}>
                            {SPANS.map(([n, l]) => (
                              <HChip key={n} small label={l} on={span === n} onPress={() => setSpan(n)} />
                            ))}
                          </View>
                          <T size={12.5} color={INK3} style={{ lineHeight: 18 }}>
                            Shows on your stay page until {short(until)}, then it disappears by itself.
                          </T>
                        </View>
                        <PressableScale onPress={() => setNotify(!notify)} haptic="select" scaleTo={0.99} accessibilityRole="checkbox" accessibilityState={{ checked: notify }} style={styles.tickRow}>
                          <View style={[styles.tick, notify ? { backgroundColor: C.primary, borderColor: C.primary } : null]}>{notify ? <Ionicons name="checkmark" size={13} color={C.white} /> : null}</View>
                          <T size={13.5} style={{ flex: 1 }}>
                            Also send to {savers ? people(savers) : 'travellers'} who saved you
                          </T>
                        </PressableScale>
                      </>
                    )}
                    <View style={styles.preview}>
                      <Small>How travellers see it on your stay page</Small>
                      <View style={[styles.pv, { backgroundColor: look.bg, borderColor: look.line }]}>
                        <Badge kind={full ? 'closed' : kind} white />
                        <T size={14} weight="600" style={{ lineHeight: 20 }}>
                          {words || 'Your words show here.'}
                        </T>
                        <T size={12} color={C.body}>
                          Posted now · shows until {short(until)}
                        </T>
                      </View>
                    </View>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                      <T size={12} color={INK3} style={{ flex: 1, lineHeight: 17 }}>
                        Romoa checks for phone numbers and outside payment links first.
                      </T>
                      <HButton small title="Post update" busy={busy} disabled={words.length < 3} onPress={post} />
                    </View>
                  </HCard>
                )}
              </FadeIn>

              <FadeIn index={4} style={{ gap: 8 }}>
                <Label right={`${live.length} live`}>Live on your stay page</Label>
                {live.length ? (
                  live.map((u) => {
                    const left = daysTo(u.show_until, today);
                    return (
                      <HCard key={u.id} style={{ paddingVertical: 14, gap: 8 }}>
                        <View style={styles.between}>
                          <Badge kind={kindOf(u.kind)} />
                          <T size={12.5} weight="600" color={AMBER}>
                            {left <= 0 ? 'Ends today' : left === 1 ? 'Ends tomorrow' : `${left} days left`}
                          </T>
                        </View>
                        <T size={14.5} weight="500" style={{ lineHeight: 21 }}>
                          {u.body}
                        </T>
                        <T size={12.5} color={INK3} style={{ lineHeight: 18 }}>
                          Posted {short(u.created_at)} · until {short(u.show_until)} · {u.seen ? `Seen by ${people(u.seen)}` : 'Just posted'}
                        </T>
                        <View style={{ flexDirection: 'row', gap: 8, paddingTop: 2 }}>
                          {u.kind !== 'full' ? (
                            <PressableScale
                              onPress={() => {
                                write(kindOf(u.kind), SPANS.find(([n]) => n >= left)?.[0] ?? 14, u.body);
                                setEditing(u);
                                setNotify(false);
                                scroll.current?.scrollTo({ y: 0, animated: true });
                              }}
                              accessibilityRole="button"
                              style={styles.mini}
                            >
                              <T size={13} weight="600">
                                Edit
                              </T>
                            </PressableScale>
                          ) : null}
                          <PressableScale onPress={() => end(u)} accessibilityRole="button" style={[styles.mini, { borderColor: '#EBC7C7' }]}>
                            <T size={13} weight="600" color={C.red}>
                              End now
                            </T>
                          </PressableScale>
                        </View>
                      </HCard>
                    );
                  })
                ) : (
                  <View style={styles.none}>
                    <T size={13.5} color={INK3}>
                      Nothing live. Your stay page shows no updates box.
                    </T>
                  </View>
                )}
              </FadeIn>

              {ended.length ? (
                <FadeIn index={5} style={{ gap: 8 }}>
                  <Label>Ended</Label>
                  <HCard style={{ paddingVertical: 2 }}>
                    {ended.map((u, i) => (
                      <View key={u.id} style={[styles.ended, i === ended.length - 1 ? { borderBottomWidth: 0 } : null]}>
                        <T size={14} color={C.body}>
                          {u.body}
                        </T>
                        <T size={12} color={INK3}>
                          Posted {short(u.created_at)} · seen by {people(u.seen)}
                        </T>
                      </View>
                    ))}
                  </HCard>
                </FadeIn>
              ) : null}
            </>
          )}
        </View>
      </Screen>
      <HostTabs active="index" />
    </KeyboardPage>
  );
}

function Small({ children }: { children: string }) {
  return (
    <T size={12.5} weight="600" color={C.body}>
      {children}
    </T>
  );
}

function Badge({ kind, white }: { kind: Kind; white?: boolean }) {
  const l = LOOK[kind];
  return (
    <View style={[styles.badge, { backgroundColor: white ? C.white : l.bg }]}>
      <T size={11} weight="700" color={l.ink} style={{ letterSpacing: 0.3 }}>
        {l.label.toUpperCase()}
      </T>
    </View>
  );
}

function DateRow({ label, value, min, onChange }: { label: string; value: string; min: string; onChange: (v: string) => void }) {
  const btn = (icon: 'chevron-back' | 'chevron-forward', to: string, off: boolean, say: string) => (
    <PressableScale onPress={() => onChange(to)} disabled={off} haptic="select" accessibilityLabel={`${label}: ${say}`} style={styles.dayBtn}>
      <Ionicons name={icon} size={15} color={C.ink} />
    </PressableScale>
  );
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <T size={14.5} weight="600" style={{ flex: 1 }}>
        {label}
      </T>
      {btn('chevron-back', addDays(value, -1), value <= min, 'one day earlier')}
      <T size={14.5} weight="700" style={{ width: 64, textAlign: 'center' }}>
        {short(value)}
      </T>
      {btn('chevron-forward', addDays(value, 1), false, 'one day later')}
    </View>
  );
}

const styles = StyleSheet.create({
  quick: { height: 40, paddingHorizontal: 8, borderRadius: 10, borderWidth: 1, borderColor: C.line, backgroundColor: C.white, alignItems: 'center', justifyContent: 'center' },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  tickRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingTop: 12, borderTopWidth: 1, borderTopColor: HAIR },
  tick: { width: 20, height: 20, borderRadius: 6, borderWidth: 1.5, borderColor: '#B9B6AF', alignItems: 'center', justifyContent: 'center' },
  preview: { gap: 6, paddingTop: 12, borderTopWidth: 1, borderTopColor: HAIR },
  pv: { padding: 12, borderRadius: 12, borderWidth: 1, gap: 6 },
  badge: { alignSelf: 'flex-start', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8 },
  posted: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingVertical: 14, borderRadius: 14, backgroundColor: C.greenSoft },
  again: { height: 34, paddingHorizontal: 12, borderRadius: 10, borderWidth: 1, borderColor: '#B8DCC8', backgroundColor: C.white, justifyContent: 'center' },
  mini: { height: 34, paddingHorizontal: 12, borderRadius: 10, borderWidth: 1, borderColor: C.edge, backgroundColor: C.white, justifyContent: 'center' },
  none: { paddingHorizontal: 16, paddingVertical: 14, borderRadius: 14, borderWidth: 1, borderStyle: 'dashed', borderColor: C.edge },
  ended: { gap: 2, paddingVertical: 11, borderBottomWidth: 1, borderBottomColor: HAIR },
  dayBtn: { width: 32, height: 32, borderRadius: 16, borderWidth: 1, borderColor: C.edge, alignItems: 'center', justifyContent: 'center' },
});

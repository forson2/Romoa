import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';

import { api, errorMessage, mediaUrl } from '../../src/api';
import { NEED_LABEL, cash } from '../../src/business';
import { H as C } from '../../src/host';
import { AMBER, HButton, HCard, HField, HSwitch, INK3, KeyboardPage, Line, StayPill, hostPad } from '../../src/hostKit';
import { PlanSheet, parseAmount } from '../../src/plan';
import { ListingPicker, useListing } from '../../src/toolsKit';
import type { Extra, StayDetail } from '../../src/types';
import { ErrorState, FadeIn, PressableScale, Screen, Skeleton, T, haptic, smooth, useToast } from '../../src/ui';

const TINTS = ['#D7E6E9', '#E4E9DA', '#D9E3EF', '#EFE6D8'];

/** What guests can book: room types, and the extras they can add. */
export default function RoomsAndExtras() {
  const toast = useToast();
  const { listings, listing, id, setId, error: listError, reload } = useListing();
  const [stay, setStay] = useState<StayDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<'rooms' | 'extras'>('rooms');
  // The extra being priced: 'new', or one that exists.
  const [editing, setEditing] = useState<Extra | 'new' | null>(null);

  const load = useCallback(async () => {
    if (!id) return;
    setError(null);
    try {
      setStay(await api.biz.listing(id));
    } catch (e) {
      setError(errorMessage(e));
    }
  }, [id]);
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const openRoom = (room?: string) => router.push({ pathname: '/business-tools/room', params: { listing: id ?? '', ...(room ? { id: room } : {}) } } as never);
  const openStay = () => router.push({ pathname: '/business-tools/listing', params: { id: id ?? '' } } as never);

  const toggle = async (x: Extra) => {
    if (!stay) return;
    const flip = (on: boolean) => setStay((s) => (s ? { ...s, extras: s.extras.map((e) => (e.id === x.id ? { ...e, is_active: on } : e)) } : s));
    flip(!x.is_active);
    try {
      await api.biz.updateExtra(stay.id, x.id, { is_active: !x.is_active });
    } catch (e) {
      flip(x.is_active);
      toast(errorMessage(e), 'error');
    }
  };

  const err = listError || error;
  const live = listing?.status === 'verified';

  return (
    <KeyboardPage>
      <Screen background={C.page} bottomSpace={120}>
        <View style={hostPad}>
          <FadeIn style={{ gap: 12 }}>
            <View style={styles.top}>
              <StayPill />
              <PressableScale onPress={() => (tab === 'rooms' ? openRoom() : setEditing('new'))} disabled={!stay} accessibilityRole="button" accessibilityLabel={tab === 'rooms' ? 'Add a room type' : 'Add an extra'} style={styles.plus}>
                <Ionicons name="add" size={22} color={C.white} />
              </PressableScale>
            </View>
            <View style={{ gap: 4 }}>
              <T size={28} weight="700" style={{ letterSpacing: -0.8, lineHeight: 33 }}>
                Rooms & extras
              </T>
              <T size={14.5} color={C.body}>
                What guests can book from you
              </T>
            </View>
          </FadeIn>

          <ListingPicker
            listings={listings}
            id={id}
            onPick={(next) => {
              setStay(null);
              setId(next);
            }}
          />

          {err ? (
            <ErrorState message={err} onRetry={() => (listError ? reload() : load())} />
          ) : listings && !listings.length ? (
            <HCard style={{ padding: 18, gap: 10 }}>
              <T size={16} weight="700">
                List your first stay
              </T>
              <T size={14} color={C.body}>
                It takes a few minutes. Then you add your rooms here.
              </T>
              <HButton title="List a stay" onPress={() => router.push('/business-start')} />
            </HCard>
          ) : !stay ? (
            <Skeleton style={{ height: 420, borderRadius: 14 }} />
          ) : (
            <>
              <FadeIn index={1} style={styles.seg}>
                {(
                  [
                    ['rooms', `Rooms ${stay.rooms.length}`],
                    ['extras', `Extras ${stay.extras.filter((x) => x.is_active).length}`],
                  ] as const
                ).map(([k, l]) => (
                  <PressableScale
                    key={k}
                    haptic="select"
                    onPress={() => {
                      smooth();
                      setTab(k);
                    }}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: tab === k }}
                    outerStyle={{ flex: 1 }}
                    style={[styles.segItem, tab === k ? styles.segOn : null]}
                  >
                    <T size={13} weight="600" color={tab === k ? C.ink : INK3}>
                      {l}
                    </T>
                  </PressableScale>
                ))}
              </FadeIn>

              {listing && !live ? (
                <PressableScale onPress={openStay} accessibilityRole="button" style={styles.notLive}>
                  <T size={13.5} color="#6B3A08" style={{ flex: 1, lineHeight: 19 }}>
                    <T size={13.5} weight="700" color="#6B3A08">
                      {listing.status === 'pending_review' ? 'Romoa is checking your stay.' : listing.status === 'suspended' ? 'Your stay is suspended.' : 'Your stay is not live yet.'}
                    </T>{' '}
                    {listing.status === 'pending_review' ? 'It usually takes 1–2 working days.' : listing.status === 'suspended' ? 'Open it to see why.' : listing.review_note ? 'Romoa asked you to fix something.' : 'Finish the details and send it for review.'}
                  </T>
                  <Ionicons name="chevron-forward" size={17} color="#6B3A08" />
                </PressableScale>
              ) : null}

              {tab === 'rooms' ? (
                <View style={{ gap: 12 }}>
                  {stay.rooms.map((r, i) => {
                    const photos = r.photos ?? [];
                    const short = 3 - photos.length;
                    const needs = r.needs ?? [];
                    return (
                      <FadeIn key={r.id} index={2 + i}>
                        <PressableScale onPress={() => openRoom(r.id)} scaleTo={0.985} accessibilityRole="button" accessibilityLabel={`Edit ${r.name}`} style={styles.room}>
                          {photos[0] ? <Image source={{ uri: mediaUrl(photos[0]) }} style={styles.photo} /> : <View style={[styles.photo, { backgroundColor: TINTS[i % TINTS.length] }]} />}
                          <View style={{ paddingHorizontal: 16, paddingVertical: 14, gap: 6 }}>
                            <View style={styles.nameRow}>
                              <T size={16.5} weight="700" lines={1} style={{ flex: 1 }}>
                                {r.name}
                              </T>
                              <T size={13} color={INK3}>
                                from{' '}
                                <T size={16} weight="700">
                                  {cash(r.price_cents, stay.currency)}
                                </T>
                              </T>
                            </View>
                            <T size={13} color={INK3}>
                              {r.units} {r.units === 1 ? 'room' : 'rooms'} · sleeps {r.sleeps}
                              {r.amenities?.includes('cot') ? ' · baby cot' : r.amenities?.includes('balcony') ? ' · balcony' : ''}
                            </T>
                            <View style={styles.tags}>
                              {!r.is_active ? <Tag label="Hidden" /> : live ? <Tag label="Live" bg={C.greenSoft} ink={C.green} /> : null}
                              {short > 0 ? <Tag label={`Add ${short} ${short === 1 ? 'photo' : 'photos'}`} bg={C.amberSoft} ink={AMBER} /> : null}
                              {needs.slice(0, 3).map((n) => (
                                <Tag key={n} label={NEED_LABEL[n]} />
                              ))}
                            </View>
                          </View>
                        </PressableScale>
                      </FadeIn>
                    );
                  })}
                  <HButton title="Add a room type" kind="plain" icon="add" onPress={() => openRoom()} />
                </View>
              ) : (
                <View style={{ gap: 12 }}>
                  <T size={13.5} color={C.body} style={{ lineHeight: 20 }}>
                    Extras show on your page and guests can add them to their stay. Tap one to change its price.
                  </T>
                  {stay.extras.length ? (
                    <HCard>
                      {stay.extras.map((x, i) => (
                        <Line key={x.id} last={i === stay.extras.length - 1} style={{ paddingVertical: 13 }}>
                          <PressableScale onPress={() => setEditing(x)} scaleTo={0.99} accessibilityRole="button" accessibilityLabel={`Change ${x.name}`} outerStyle={{ flex: 1 }} style={{ gap: 2, opacity: x.is_active ? 1 : 0.5 }}>
                            <View style={styles.nameRow}>
                              <T size={15} weight="600" style={{ flex: 1 }}>
                                {x.name}
                              </T>
                              <T size={13.5} weight="600">
                                {cash(x.price_cents, stay.currency)}
                              </T>
                            </View>
                            <T size={12.5} color={INK3}>
                              {x.is_active ? 'Per booking' : 'Off · guests do not see it'}
                            </T>
                          </PressableScale>
                          <HSwitch on={x.is_active} onChange={() => toggle(x)} label={x.name} />
                        </Line>
                      ))}
                    </HCard>
                  ) : null}
                  <HButton title="Add an extra" kind="plain" icon="add" onPress={() => setEditing('new')} />
                </View>
              )}

              <PressableScale onPress={openStay} accessibilityRole="link" style={{ alignSelf: 'flex-start' }}>
                <T size={13.5} weight="600" color={C.primary}>
                  Stay photos, open days and cancellation
                </T>
              </PressableScale>
            </>
          )}
        </View>
      </Screen>
      {stay ? (
        <ExtraSheet
          stay={stay}
          extra={editing}
          onClose={() => setEditing(null)}
          onSaved={(x) => {
            setEditing(null);
            smooth();
            setStay((s) => (s ? { ...s, extras: s.extras.some((e) => e.id === x.id) ? s.extras.map((e) => (e.id === x.id ? x : e)) : [...s.extras, x] } : s));
          }}
        />
      ) : null}
    </KeyboardPage>
  );
}

function Tag({ label, bg = '#EFEDE9', ink = C.body }: { label: string; bg?: string; ink?: string }) {
  return (
    <View style={[styles.tag, { backgroundColor: bg }]}>
      <T size={11.5} weight="600" color={ink}>
        {label}
      </T>
    </View>
  );
}

function ExtraSheet({ stay, extra, onClose, onSaved }: { stay: StayDetail; extra: Extra | 'new' | null; onClose: () => void; onSaved: (x: Extra) => void }) {
  const [name, setName] = useState('');
  const [price, setPrice] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [seen, setSeen] = useState<Extra | 'new' | null>(null);
  // Fill the boxes each time another extra is opened.
  if (extra !== seen) {
    setSeen(extra);
    if (extra) {
      setName(extra === 'new' ? '' : extra.name);
      setPrice(extra === 'new' ? '' : String(extra.price_cents / 100));
      setProblem(null);
    }
  }
  const save = async () => {
    const cents = parseAmount(price);
    if (name.trim().length < 2) return setProblem('Give it a name guests understand.');
    if (cents == null || !price.trim()) return setProblem('Add a price, like 25.');
    setBusy(true);
    try {
      const body = { name: name.trim(), price_cents: cents };
      const x = extra && extra !== 'new' ? await api.biz.updateExtra(stay.id, extra.id, body) : await api.biz.addExtra(stay.id, body);
      haptic.success();
      onSaved(x);
    } catch (e) {
      setProblem(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <PlanSheet visible={!!extra} onClose={onClose} background={C.page}>
      <T size={20} weight="700">
        {seen === 'new' ? 'Add an extra' : 'Change this extra'}
      </T>
      <HField label="What is it?" value={name} onChangeText={setName} placeholder="e.g. Airport pickup" maxLength={120} />
      <HField label={`Price per booking, in ${stay.currency}`} value={price} onChangeText={setPrice} keyboardType="decimal-pad" placeholder="25" maxLength={10} />
      {problem ? (
        <T size={13} color={C.red}>
          {problem}
        </T>
      ) : null}
      <HButton title="Save" busy={busy} onPress={save} />
    </PlanSheet>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  plus: { width: 42, height: 42, borderRadius: 21, backgroundColor: C.primary, alignItems: 'center', justifyContent: 'center' },
  seg: { flexDirection: 'row', gap: 3, padding: 3, borderRadius: 11, backgroundColor: '#ECEAE5' },
  segItem: { height: 34, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  segOn: { backgroundColor: C.white, shadowColor: '#15171C', shadowOpacity: 0.12, shadowRadius: 2, shadowOffset: { width: 0, height: 1 }, elevation: 1 },
  notLive: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 12, borderRadius: 12, backgroundColor: C.amberSoft },
  room: { borderRadius: 14, backgroundColor: C.white, borderWidth: 1, borderColor: C.line, overflow: 'hidden' },
  photo: { height: 128, width: '100%' },
  nameRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 8 },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  tag: { height: 22, paddingHorizontal: 8, borderRadius: 11, justifyContent: 'center' },
});

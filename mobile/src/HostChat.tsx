/** Romoa Host's side of a chat: the booking on top, teal for the stay, quick answers above the message box. */
import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { api, errorMessage } from './api';
import { cash, shortDates } from './business';
import { dialog } from './dialog';
import { FontFamily, fontFile } from './fonts';
import { isoDate } from './format';
import { H as C } from './host';
import { BackRow, INK3, KeyboardPage } from './hostKit';
import { deviceLang, langName, translateText } from './translate';
import type { ChatMessage, GuestBooking } from './types';
import { FadeIn, PressableScale, Skeleton, T, haptic, smooth, useToast } from './ui';

const REASONS = ['Rude or threatening', 'Asked to pay outside Romoa', 'Damage to property', 'Something else'];

const stamp = (iso: string) => {
  const d = new Date(iso);
  const at = d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  const days = Math.floor((new Date(new Date().toDateString()).getTime() - new Date(d.toDateString()).getTime()) / 86_400_000);
  if (days <= 0) return at;
  return `${days < 7 ? d.toLocaleDateString('en-GB', { weekday: 'short' }) : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })} ${at}`;
};

/** Ready answers that fit what the guest just asked. */
function answers(last: ChatMessage | undefined, b: GuestBooking | null): string[] {
  if (!last || last.mine) return [];
  const text = last.body.toLowerCase();
  const from = b?.check_in_time?.slice(0, 5) ?? '14:00';
  if (/check.?out|late|flight/.test(text)) return ['Yes, that is fine, no charge', 'Yes, for a small extra charge', 'Sorry, the room is booked that day'];
  if (/pick.?up|airport|taxi|driver/.test(text)) return ['Yes, the pickup is on', 'Which flight are you on?', 'You can add a pickup to your booking'];
  if (/check.?in|arriv|early/.test(text)) return [`Check-in is from ${from}`, 'Yes, come early, the room is ready', 'You can leave your bags with us'];
  if (/cot|crib|baby|kid|child/.test(text)) return ['Yes, we will put it in your room', 'How old are the children?'];
  return ['Yes, all ready for you', 'Let me check and write back soon', `Check-in is from ${from}`];
}

function replyTime(list: ChatMessage[]): string | null {
  const gaps: number[] = [];
  list.forEach((m, i) => {
    const before = list[i - 1];
    if (before?.mine && !m.mine) gaps.push(new Date(m.created_at).getTime() - new Date(before.created_at).getTime());
  });
  if (!gaps.length) return null;
  const mins = Math.max(1, Math.round(gaps.sort((a, b) => a - b)[Math.floor(gaps.length / 2)] / 60_000));
  return mins < 60 ? `Replies in ~${mins} min` : mins < 1440 ? `Replies in ~${Math.round(mins / 60)} h` : null;
}

export function HostChat({ id, title, booking }: { id: string; title?: string; booking?: string }) {
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const me = deviceLang();
  const [msgs, setMsgs] = useState<ChatMessage[] | null>(null);
  const [b, setB] = useState<GuestBooking | null>(null);
  const [name, setName] = useState(title ?? 'Guest');
  const [shown, setShown] = useState<Record<number, string>>({});
  const [original, setOriginal] = useState(false);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const scroll = useRef<ScrollView>(null);

  // The booking this chat is about: given by the page that opened it, or found through the inbox.
  useEffect(() => {
    (async () => {
      try {
        let bid = booking;
        if (!bid) {
          const t = (await api.biz.inbox()).find((x) => x.conversation_id === id);
          if (t) setName(t.guest_name);
          bid = t?.booking_id ?? undefined;
        }
        if (bid) setB((await api.biz.bookings()).find((x) => x.id === bid) ?? null);
      } catch {
        // The chat works without the card.
      }
    })();
  }, [booking, id]);

  const load = useCallback(async () => {
    try {
      const list = await api.biz.messages(id);
      setMsgs((old) => {
        if (!old || old.length !== list.length) smooth();
        return list;
      });
    } catch (e) {
      toast(errorMessage(e), 'error');
    }
  }, [id, toast]);
  // Look for new messages every 8 seconds while the chat is open.
  useFocusEffect(
    useCallback(() => {
      load();
      const t = setInterval(load, 8_000);
      return () => clearInterval(t);
    }, [load]),
  );

  // Translate what the guest wrote when it is not in this phone's language.
  useEffect(() => {
    msgs
      ?.filter((m) => !m.mine && m.lang !== me && shown[m.id] === undefined)
      .forEach((m) => {
        translateText(m.body, m.lang, me)
          .then((t) => setShown((s) => ({ ...s, [m.id]: t })))
          .catch(() => setShown((s) => ({ ...s, [m.id]: '' })));
      });
  }, [msgs, me, shown]);

  const list = useMemo(() => msgs ?? [], [msgs]);
  const foreign = list.find((m) => !m.mine && m.lang !== me)?.lang;
  const quick = answers(list[list.length - 1], b);
  const speed = useMemo(() => replyTime(list), [list]);

  const send = async (text: string) => {
    const body = text.trim();
    if (!body || sending) return;
    setSending(true);
    try {
      const next = await api.biz.sendMessage(id, body, me);
      haptic.firm();
      smooth();
      setMsgs(next);
      setDraft('');
    } catch (e) {
      toast(errorMessage(e), 'error');
    } finally {
      setSending(false);
    }
  };

  const report = () =>
    dialog('Report this guest?', "Romoa's team reads every report within a day. The guest isn't told who reported.", [
      ...REASONS.map((r) => ({
        text: r,
        onPress: async () => {
          try {
            await api.biz.reportGuest(id, r);
            haptic.success();
            toast("Reported. We'll get back to you within a day.");
          } catch (e) {
            toast(errorMessage(e), 'error');
          }
        },
      })),
      { text: 'Cancel', style: 'cancel' as const },
    ]);

  const today = isoDate(new Date());
  const cardNote = b
    ? `${b.status === 'checked_in' ? 'In house' : b.status === 'completed' ? 'Stayed' : b.check_in === today ? `Arrives today ${b.check_in_time?.slice(0, 5) ?? ''}`.trim() : `${b.nights} ${b.nights === 1 ? 'night' : 'nights'}`} · paid ${cash(b.total_cents, b.currency)}`
    : '';

  return (
    <FontFamily.Provider value="dm">
      <KeyboardPage>
        <View style={{ paddingTop: insets.top + 12, paddingHorizontal: 20, paddingBottom: 12, gap: 16 }}>
          <BackRow
            title={name}
            home="/business/inbox"
            right={
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                {speed ? (
                  <T size={12.5} color={INK3}>
                    {speed}
                  </T>
                ) : null}
                <PressableScale onPress={report} accessibilityRole="button" accessibilityLabel="Report this guest" style={styles.more}>
                  <Ionicons name="flag-outline" size={17} color={INK3} />
                </PressableScale>
              </View>
            }
          />
          {b ? (
            <FadeIn index={1}>
              <PressableScale scaleTo={0.98} onPress={() => router.push({ pathname: '/business-tools/booking', params: { id: b.id } } as never)} accessibilityRole="button" style={styles.card}>
                <View style={styles.tile}>
                  <Ionicons name="bed-outline" size={18} color={C.primary} />
                </View>
                <View style={{ flex: 1, gap: 1 }}>
                  <T size={14} weight="600" lines={1}>
                    {b.room_name} · {shortDates(b.check_in, b.check_out)}
                  </T>
                  <T size={12.5} color={INK3} lines={1}>
                    {cardNote}
                  </T>
                </View>
                <Ionicons name="chevron-forward" size={17} color={INK3} />
              </PressableScale>
            </FadeIn>
          ) : null}
          {foreign ? (
            <View style={styles.lang}>
              <T size={12.5} color={C.blueDark} style={{ flex: 1 }}>
                {original ? 'Showing what they wrote' : `Translated from ${langName(foreign)}`}
              </T>
              <PressableScale onPress={() => setOriginal((v) => !v)} accessibilityRole="button">
                <T size={12.5} weight="600" color={C.primary}>
                  {original ? `Show in ${langName(me)}` : 'See original'}
                </T>
              </PressableScale>
            </View>
          ) : null}
        </View>

        <ScrollView ref={scroll} style={{ flex: 1 }} contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 6, paddingBottom: 20, gap: 10 }} onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: true })}>
          {!msgs ? (
            <>
              <Skeleton style={{ height: 46, width: '70%' }} />
              <Skeleton style={{ height: 46, width: '60%', alignSelf: 'flex-end' }} />
            </>
          ) : list.length === 0 ? (
            <T size={14} color={INK3} style={{ textAlign: 'center', marginTop: 30 }}>
              No messages yet. Say hello to your guest.
            </T>
          ) : (
            list.map((m) => {
              const translated = !m.mine && m.lang !== me ? shown[m.id] : undefined;
              return (
                <FadeIn key={m.id} rise={8} style={{ alignItems: m.mine ? 'flex-end' : 'flex-start', gap: 3 }}>
                  <View style={[styles.bubble, m.mine ? styles.mine : styles.theirs]}>
                    <T size={14.5} color={m.mine ? C.white : C.ink} style={{ lineHeight: 21 }}>
                      {translated && !original ? translated : m.body}
                    </T>
                  </View>
                  <T size={11.5} color={INK3}>
                    {stamp(m.created_at)}
                  </T>
                </FadeIn>
              );
            })
          )}
        </ScrollView>

        <View style={[styles.compose, { paddingBottom: Math.max(insets.bottom, 14) + 4 }]}>
          {quick.length ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={{ flexGrow: 0, marginHorizontal: -16 }} contentContainerStyle={{ gap: 6, paddingHorizontal: 16 }}>
              {quick.map((q) => (
                <PressableScale key={q} onPress={() => send(q)} disabled={sending} accessibilityRole="button" style={styles.quick}>
                  <T size={13} weight="600" color={C.blueDark}>
                    {q}
                  </T>
                </PressableScale>
              ))}
            </ScrollView>
          ) : null}
          <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8 }}>
            <TextInput
              value={draft}
              onChangeText={setDraft}
              placeholder="Write a message"
              placeholderTextColor="#8A8F99"
              accessibilityLabel="Message"
              multiline
              maxLength={2000}
              style={[styles.input, { fontFamily: fontFile('dm', '400') }]}
            />
            <PressableScale onPress={() => send(draft)} disabled={!draft.trim() || sending} accessibilityRole="button" accessibilityLabel="Send" style={styles.send}>
              <Ionicons name="paper-plane-outline" size={18} color={C.white} />
            </PressableScale>
          </View>
        </View>
      </KeyboardPage>
    </FontFamily.Provider>
  );
}

const styles = StyleSheet.create({
  more: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  card: { borderRadius: 14, backgroundColor: C.white, borderWidth: 1, borderColor: C.line, paddingVertical: 12, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 12 },
  tile: { width: 38, height: 38, borderRadius: 10, backgroundColor: C.soft, alignItems: 'center', justifyContent: 'center' },
  lang: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 9, borderRadius: 12, backgroundColor: C.soft },
  bubble: { maxWidth: '80%', paddingHorizontal: 14, paddingVertical: 10, borderRadius: 16, borderWidth: 1 },
  mine: { backgroundColor: C.primary, borderColor: C.primary, borderBottomRightRadius: 4 },
  theirs: { backgroundColor: C.white, borderColor: C.line, borderBottomLeftRadius: 4 },
  compose: { paddingTop: 10, paddingHorizontal: 16, gap: 10, backgroundColor: C.white, borderTopWidth: 1, borderTopColor: C.line },
  quick: { height: 34, paddingHorizontal: 12, borderRadius: 17, borderWidth: 1, borderColor: '#CFE4EA', backgroundColor: C.soft, justifyContent: 'center' },
  input: { flex: 1, minHeight: 44, maxHeight: 120, paddingHorizontal: 14, paddingTop: 12, paddingBottom: 12, borderRadius: 22, borderWidth: 1, borderColor: C.edge, backgroundColor: C.page, fontSize: 14.5, color: C.ink },
  send: { width: 44, height: 44, borderRadius: 22, backgroundColor: C.primary, alignItems: 'center', justifyContent: 'center' },
});

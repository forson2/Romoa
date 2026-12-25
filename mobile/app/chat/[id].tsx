import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Image, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { api, errorMessage, mediaUrl } from '../../src/api';
import { avatarColor, cash } from '../../src/business';
import { ago } from '../../src/kit';
import { deviceLang, langName, translateText } from '../../src/translate';
import type { ChatMessage, Conversation } from '../../src/types';
import { C, Chip, FadeIn, PressableScale, RoundButton, Skeleton, T, haptic, smooth, useToast } from '../../src/ui';

const STAYS = ['hotel', 'guesthouse', 'lodge', 'villa', 'apartment'];
const BIZ_QUICK = ['Yes, all ready for you ✓', 'Here is our location', 'Check-in is from 14:00', 'See you soon!'];
const GUEST_QUICK = ['Is it available on my dates?', 'Is the food halal?', 'Do you have airport pickup?', 'Can I check in early?'];
const PLACE_REASONS = ['Asked to pay outside Romoa', 'Rude or threatening', 'Not what was promised', 'Something else'];
const GUEST_REASONS = ['Rude or threatening', 'Asked to pay outside Romoa', 'Damage to property', 'Something else'];

/** A chat between a traveller and a place. `id` is the conversation; `as=business` when the business opens it. */
export default function Chat() {
  const { id, as, title, sub } = useLocalSearchParams<{ id: string; as?: string; title?: string; sub?: string }>();
  const business = as === 'business';
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const me = deviceLang();
  const [place, setPlace] = useState<Conversation | null>(null);
  const [msgs, setMsgs] = useState<ChatMessage[] | null>(null);
  const [shown, setShown] = useState<Record<number, string>>({});
  const [original, setOriginal] = useState(false);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [menu, setMenu] = useState(false);
  const [reporting, setReporting] = useState(false);
  const [reported, setReported] = useState<string | null>(null);
  const scroll = useRef<ScrollView>(null);

  useEffect(() => {
    if (!business) api.conversation(id).then(setPlace).catch(() => undefined);
  }, [business, id]);

  const load = useCallback(async () => {
    try {
      const list = business ? await api.biz.messages(id) : await api.messages(id);
      setMsgs((old: ChatMessage[] | null) => {
        if (!old || old.length !== list.length) smooth();
        return list;
      });
    } catch (e) {
      toast(errorMessage(e), 'error');
    }
  }, [business, id, toast]);

  // Look for new messages every 8 seconds while the chat is open.
  useFocusEffect(
    useCallback(() => {
      load();
      const t = setInterval(load, 8_000);
      return () => clearInterval(t);
    }, [load]),
  );

  // Translate messages from the other side that are not in this phone's language.
  useEffect(() => {
    if (!msgs) return;
    (msgs as ChatMessage[])
      .filter((m) => !m.mine && m.lang !== me && shown[m.id] === undefined)
      .forEach((m) => {
        translateText(m.body, m.lang, me)
          .then((t) => setShown((s: Record<number, string>) => ({ ...s, [m.id]: t })))
          .catch(() => setShown((s: Record<number, string>) => ({ ...s, [m.id]: '' })));
      });
  }, [msgs, me, shown]);

  const list: ChatMessage[] = msgs ?? [];
  const foreign = list.find((m) => !m.mine && m.lang !== me)?.lang;
  const name = business ? title ?? 'Guest' : place?.business_name ?? title ?? 'Messages';
  const subline = business
    ? sub ?? ''
    : place
      ? place.answer_hours != null
        ? `Usually answers within ${Math.max(1, Math.round(place.answer_hours))} h`
        : place.destination_name
      : '';

  const send = async (text: string) => {
    const body = text.trim();
    if (!body || sending) return;
    setSending(true);
    try {
      const next = business ? await api.biz.sendMessage(id, body, me) : await api.sendMessage(id, body, me);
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

  const report = async (reason: string) => {
    try {
      if (business) await api.biz.reportGuest(id, reason);
      else await api.reportPlace(id, reason);
      haptic.success();
      smooth();
      setReported(reason);
      setReporting(false);
    } catch (e) {
      toast(errorMessage(e), 'error');
    }
  };

  const openPlace = () => {
    if (!place) return;
    setMenu(false);
    router.push(STAYS.includes(place.business_kind) ? `/stay/${place.business_id}` : `/service/${place.business_id}`);
  };

  const toggleMute = async () => {
    if (!place) return;
    setMenu(false);
    try {
      setPlace(await api.muteConversation(place.id, !place.muted));
      toast(place.muted ? 'Alerts on for this chat' : 'Chat muted');
    } catch (e) {
      toast(errorMessage(e), 'error');
    }
  };

  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w: string) => w[0])
    .join('')
    .toUpperCase();

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: C.page }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={[styles.head, { paddingTop: insets.top + 8 }]}>
        <RoundButton icon="chevron-back" label="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace(business ? '/business/inbox' : '/messages'))} />
        {place?.logo_url ? (
          <Image source={{ uri: mediaUrl(place.logo_url) }} style={styles.logo} />
        ) : (
          <View style={[styles.logo, { backgroundColor: avatarColor(name) }]}>
            <T size={14} weight="700" color={C.white}>
              {initials}
            </T>
          </View>
        )}
        <View style={{ flex: 1 }}>
          <T size={16} weight="700" lines={1}>
            {name}
          </T>
          {subline ? (
            <T size={12} color={business ? C.muted : C.green} weight="600" lines={1}>
              {subline}
            </T>
          ) : null}
        </View>
        <PressableScale onPress={() => (business ? setReporting((v: boolean) => !v) : setMenu((v: boolean) => !v))} style={styles.more} accessibilityLabel="More">
          {business ? (
            <T size={12} weight="700" color={C.red}>
              Report
            </T>
          ) : (
            <Ionicons name="ellipsis-horizontal" size={18} color={C.ink} />
          )}
        </PressableScale>
      </View>

      {menu && place ? (
        <FadeIn style={styles.menu}>
          <PressableScale onPress={openPlace} style={styles.menuRow}>
            <T weight="600">See their page</T>
          </PressableScale>
          <PressableScale onPress={toggleMute} style={[styles.menuRow, styles.menuLine]}>
            <T weight="600">{place.muted ? 'Turn on alerts' : 'Mute this chat'}</T>
          </PressableScale>
          <PressableScale
            onPress={() => {
              setMenu(false);
              setReporting(true);
            }}
            style={[styles.menuRow, styles.menuLine]}
          >
            <T weight="700" color={C.red}>
              Report this place
            </T>
          </PressableScale>
        </FadeIn>
      ) : null}

      {!business && place ? (
        <View style={styles.pinned}>
          {place.cover ? (
            <Image source={{ uri: mediaUrl(place.cover) }} style={styles.pinImg} />
          ) : (
            <View style={[styles.pinImg, { backgroundColor: avatarColor(place.business_name) }]} />
          )}
          <View style={{ flex: 1 }}>
            <T weight="700" lines={1}>
              {place.tag === 'question' ? place.business_name : place.context}
            </T>
            <T size={12} color={C.muted} lines={1}>
              {place.rating ? `★ ${place.rating.toFixed(1)} · ` : ''}
              {place.from_cents != null ? `from ${cash(place.from_cents, place.currency)} · ` : ''}
              {place.destination_name}
            </T>
          </View>
          <PressableScale onPress={openPlace} style={styles.bookBtn}>
            <T size={13} weight="700" color={C.white}>
              {place.tag === 'booked' ? 'View' : 'Book'}
            </T>
          </PressableScale>
        </View>
      ) : null}

      {reporting ? (
        <FadeIn style={styles.reportBox}>
          <T weight="700" color="#7F1D1D">
            What happened?
          </T>
          <T size={12} color="#991B1B">
            Romoa's team reads every report within a day. {business ? "The guest isn't" : "The place isn't"} told who reported.
          </T>
          <View style={styles.wrap}>
            {(business ? GUEST_REASONS : PLACE_REASONS).map((r) => (
              <Chip key={r} small label={r} onPress={() => report(r)} />
            ))}
          </View>
        </FadeIn>
      ) : null}
      {reported ? (
        <View style={[styles.note, { backgroundColor: C.bg }]}>
          <T size={13} weight="600" color={C.body}>
            ✓ Reported: {reported}. We'll get back to you within a day.
          </T>
        </View>
      ) : null}
      {foreign ? (
        <View style={[styles.note, styles.between]}>
          <T size={12} weight="600" color="#1E3A8A" style={{ flex: 1 }}>
            🌐 {original ? 'Showing what they wrote' : `Translated from ${langName(foreign)}`}
          </T>
          <PressableScale onPress={() => setOriginal((v: boolean) => !v)}>
            <T size={12} weight="700" color={C.primary}>
              {original ? `Show in ${langName(me)}` : 'See original'}
            </T>
          </PressableScale>
        </View>
      ) : null}

      <ScrollView
        ref={scroll}
        style={{ flex: 1 }}
        contentContainerStyle={{ padding: 16, gap: 8 }}
        onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: true })}
      >
        {!business ? (
          <View style={styles.safe}>
            <Ionicons name="shield-checkmark-outline" size={16} color={C.amberInk} />
            <T size={12} color="#78350F" style={{ flex: 1, lineHeight: 17 }}>
              Pay only through Romoa. Your money is held safely until your stay, and you're covered if anything goes wrong.
            </T>
          </View>
        ) : null}
        {!msgs ? (
          <>
            <Skeleton style={{ height: 50, width: '70%' }} />
            <Skeleton style={{ height: 50, width: '60%', alignSelf: 'flex-end' }} />
          </>
        ) : list.length === 0 ? (
          <T color={C.muted} style={{ textAlign: 'center', marginTop: 30 }}>
            {business ? 'No messages yet. Say hello to your guest.' : 'Ask anything before you book. Tap a question below or write your own.'}
          </T>
        ) : (
          list.map((m) => {
            const translated = !m.mine && m.lang !== me ? shown[m.id] : undefined;
            const text = translated && !original ? translated : m.body;
            return (
              <FadeIn key={m.id} style={[styles.bubble, m.mine ? styles.mine : styles.theirs]}>
                <T size={15} color={m.mine ? C.white : C.ink} style={{ lineHeight: 21 }}>
                  {text}
                </T>
                <T size={11} color={m.mine ? '#BFDBFE' : C.faint} style={{ alignSelf: 'flex-end' }}>
                  {ago(m.created_at)}
                  {translated && !original ? ' · translated' : ''}
                </T>
              </FadeIn>
            );
          })
        )}
      </ScrollView>

      <View style={[styles.compose, { paddingBottom: Math.max(insets.bottom, 12) }]}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, paddingHorizontal: 12 }} style={{ flexGrow: 0 }}>
          {(business ? BIZ_QUICK : GUEST_QUICK)
            .filter((q) => !list.some((m) => m.mine && m.body === q))
            .map((q) => (
              <Chip key={q} small tone="blue" label={q} onPress={() => send(q)} />
            ))}
        </ScrollView>
        <View style={styles.inputRow}>
          <TextInput
            value={draft}
            onChangeText={setDraft}
            placeholder={business ? 'Write a message' : 'Ask anything before you book…'}
            placeholderTextColor={C.slate}
            style={styles.input}
            multiline
            maxLength={2000}
          />
          <PressableScale onPress={() => send(draft)} disabled={!draft.trim() || sending} style={[styles.send, !draft.trim() && { opacity: 0.5 }]} accessibilityLabel="Send">
            <Ionicons name="send" size={18} color={C.white} />
          </PressableScale>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingBottom: 10, backgroundColor: C.white, borderBottomWidth: 1, borderBottomColor: C.line },
  logo: { width: 42, height: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  more: { minWidth: 40, height: 40, paddingHorizontal: 10, borderRadius: 20, backgroundColor: C.bg, alignItems: 'center', justifyContent: 'center' },
  menu: { position: 'absolute', right: 14, top: 110, zIndex: 10, width: 220, borderRadius: 18, backgroundColor: C.white, borderWidth: 1, borderColor: C.line, overflow: 'hidden', elevation: 12, shadowColor: '#0F172A', shadowOpacity: 0.18, shadowRadius: 20, shadowOffset: { width: 0, height: 10 } },
  menuRow: { paddingHorizontal: 16, paddingVertical: 14 },
  menuLine: { borderTopWidth: 1, borderTopColor: C.line },
  pinned: { flexDirection: 'row', alignItems: 'center', gap: 10, margin: 12, marginBottom: 0, padding: 10, borderRadius: 18, backgroundColor: C.white, borderWidth: 1, borderColor: C.line },
  pinImg: { width: 48, height: 48, borderRadius: 14 },
  bookBtn: { height: 38, paddingHorizontal: 14, borderRadius: 12, backgroundColor: C.primary, justifyContent: 'center' },
  reportBox: { margin: 12, marginBottom: 0, padding: 12, borderRadius: 14, backgroundColor: '#FEF2F2', borderWidth: 1, borderColor: '#FECACA', gap: 6 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4 },
  note: { marginHorizontal: 12, marginTop: 10, padding: 10, borderRadius: 12, backgroundColor: C.soft },
  between: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  safe: { flexDirection: 'row', gap: 8, alignSelf: 'center', maxWidth: '94%', padding: 10, borderRadius: 14, backgroundColor: '#FFFBEB', borderWidth: 1, borderColor: '#FDE68A', marginBottom: 6 },
  bubble: { maxWidth: '82%', paddingHorizontal: 12, paddingVertical: 9, borderRadius: 18, gap: 3 },
  mine: { alignSelf: 'flex-end', backgroundColor: C.primary, borderBottomRightRadius: 6 },
  theirs: { alignSelf: 'flex-start', backgroundColor: C.white, borderWidth: 1, borderColor: C.line, borderBottomLeftRadius: 6 },
  compose: { gap: 8, paddingTop: 10, backgroundColor: C.white, borderTopWidth: 1, borderTopColor: C.line },
  inputRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, paddingHorizontal: 12 },
  input: { flex: 1, minHeight: 46, maxHeight: 120, borderRadius: 23, borderWidth: 1.5, borderColor: C.edge, paddingHorizontal: 16, paddingVertical: 11, fontSize: 15, color: C.ink },
  send: { width: 46, height: 46, borderRadius: 23, backgroundColor: C.primary, alignItems: 'center', justifyContent: 'center' },
});

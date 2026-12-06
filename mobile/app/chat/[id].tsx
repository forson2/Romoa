import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { api, errorMessage } from '../../src/api';
import { ago } from '../../src/kit';
import { deviceLang, langName, translateText } from '../../src/translate';
import type { ChatMessage } from '../../src/types';
import { C, Chip, FadeIn, PressableScale, RoundButton, Skeleton, T, haptic, smooth, useToast } from '../../src/ui';

const QUICK = ['Yes, all ready for you ✓', 'Here is our location', 'Check-in is from 14:00', 'See you soon!'];
const REASONS = ['Rude or threatening', 'Asked to pay outside Romoa', 'Damage to property', 'Something else'];

/** Chat between a guest and the business for one booking. `as=business` when the business side opens it. */
export default function Chat() {
  const { id, as, title, sub } = useLocalSearchParams<{ id: string; as?: string; title?: string; sub?: string }>();
  const business = as === 'business';
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const me = deviceLang();
  const [msgs, setMsgs] = useState<ChatMessage[] | null>(null);
  const [shown, setShown] = useState<Record<number, string>>({});
  const [original, setOriginal] = useState(false);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [reporting, setReporting] = useState(false);
  const [reported, setReported] = useState<string | null>(null);
  const scroll = useRef<ScrollView>(null);

  const load = useCallback(async () => {
    try {
      const list = business ? await api.biz.messages(id) : await api.messages(id);
      setMsgs((old) => {
        if (!old || old.length !== list.length) smooth();
        return list;
      });
    } catch (e) {
      toast(errorMessage(e), 'error');
    }
  }, [business, id, toast]);

  // Check for new messages every 10 seconds while the chat is open.
  useFocusEffect(
    useCallback(() => {
      load();
      const t = setInterval(load, 10_000);
      return () => clearInterval(t);
    }, [load]),
  );

  // Translate messages from the other side that are not in this phone's language.
  useEffect(() => {
    if (!msgs) return;
    msgs
      .filter((m) => !m.mine && m.lang !== me && shown[m.id] === undefined)
      .forEach((m) => {
        translateText(m.body, m.lang, me)
          .then((t) => setShown((s) => ({ ...s, [m.id]: t })))
          .catch(() => setShown((s) => ({ ...s, [m.id]: '' })));
      });
  }, [msgs, me, shown]);

  const foreign = msgs?.find((m) => !m.mine && m.lang !== me)?.lang;

  const send = async (text: string) => {
    const body = text.trim();
    if (!body || sending) return;
    setSending(true);
    try {
      const list = business ? await api.biz.sendMessage(id, body, me) : await api.sendMessage(id, body, me);
      haptic.firm();
      smooth();
      setMsgs(list);
      setDraft('');
    } catch (e) {
      toast(errorMessage(e), 'error');
    } finally {
      setSending(false);
    }
  };

  const report = async (reason: string) => {
    try {
      await api.biz.report(id, reason);
      haptic.success();
      smooth();
      setReported(reason);
      setReporting(false);
    } catch (e) {
      toast(errorMessage(e), 'error');
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: C.page }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={[styles.head, { paddingTop: insets.top + 8 }]}>
        <RoundButton icon="chevron-back" label="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
        <View style={{ flex: 1 }}>
          <T size={17} weight="700" lines={1}>
            {title ?? 'Messages'}
          </T>
          {sub ? (
            <T size={12} color={C.muted} lines={1}>
              {sub}
            </T>
          ) : null}
        </View>
        {business ? (
          <PressableScale onPress={() => setReporting((v) => !v)} style={styles.report} accessibilityLabel="Report this guest">
            <T size={12} weight="700" color={C.red}>
              Report
            </T>
          </PressableScale>
        ) : null}
      </View>

      {reporting ? (
        <FadeIn style={styles.reportBox}>
          <T weight="700" color="#7F1D1D">
            What happened?
          </T>
          <T size={12} color="#991B1B">
            Romoa's team reads every report within a day. The guest isn't told who reported.
          </T>
          <View style={styles.wrap}>
            {REASONS.map((r) => (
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
        <View style={[styles.note, { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }]}>
          <T size={12} weight="600" color="#1E3A8A" style={{ flex: 1 }}>
            🌐 {original ? 'Showing what they wrote' : `Translated from ${langName(foreign)}`}
          </T>
          <PressableScale onPress={() => setOriginal((v) => !v)}>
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
        {!msgs ? (
          <>
            <Skeleton style={{ height: 50, width: '70%' }} />
            <Skeleton style={{ height: 50, width: '60%', alignSelf: 'flex-end' }} />
          </>
        ) : msgs.length === 0 ? (
          <T color={C.muted} style={{ textAlign: 'center', marginTop: 40 }}>
            {business ? 'No messages yet. Say hello to your guest.' : 'Ask anything about your stay. The place usually answers within a few hours.'}
          </T>
        ) : (
          msgs.map((m) => {
            const translated = !m.mine && m.lang !== me ? shown[m.id] : undefined;
            const text = translated && !original ? translated : m.body;
            return (
              <View key={m.id} style={[styles.bubble, m.mine ? styles.mine : styles.theirs]}>
                <T size={15} color={m.mine ? C.white : C.ink} style={{ lineHeight: 21 }}>
                  {text}
                </T>
                <T size={11} color={m.mine ? '#BFDBFE' : C.faint}>
                  {ago(m.created_at)}
                  {translated && !original ? ' · translated' : ''}
                </T>
              </View>
            );
          })
        )}
      </ScrollView>

      {business ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, paddingHorizontal: 16, paddingBottom: 8 }} style={{ flexGrow: 0 }}>
          {QUICK.map((q) => (
            <Chip key={q} small tone="blue" label={q} onPress={() => send(q)} />
          ))}
        </ScrollView>
      ) : null}
      <View style={[styles.compose, { paddingBottom: Math.max(insets.bottom, 12) }]}>
        <TextInput
          value={draft}
          onChangeText={setDraft}
          placeholder="Write a message"
          placeholderTextColor={C.slate}
          style={styles.input}
          multiline
          maxLength={2000}
        />
        <PressableScale onPress={() => send(draft)} disabled={!draft.trim() || sending} style={[styles.send, !draft.trim() && { opacity: 0.5 }]} accessibilityLabel="Send">
          <Ionicons name="send" size={18} color={C.white} />
        </PressableScale>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingBottom: 10, backgroundColor: C.white, borderBottomWidth: 1, borderBottomColor: C.line },
  report: { height: 32, paddingHorizontal: 10, borderRadius: 10, borderWidth: 1, borderColor: '#FECACA', alignItems: 'center', justifyContent: 'center' },
  reportBox: { margin: 12, padding: 12, borderRadius: 14, backgroundColor: '#FEF2F2', borderWidth: 1, borderColor: '#FECACA', gap: 6 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4 },
  note: { marginHorizontal: 12, marginTop: 10, padding: 10, borderRadius: 12, backgroundColor: C.soft },
  bubble: { maxWidth: '82%', paddingHorizontal: 12, paddingVertical: 9, borderRadius: 16, gap: 3 },
  mine: { alignSelf: 'flex-end', backgroundColor: C.primary, borderBottomRightRadius: 6 },
  theirs: { alignSelf: 'flex-start', backgroundColor: C.white, borderWidth: 1, borderColor: C.line, borderBottomLeftRadius: 6 },
  compose: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, paddingHorizontal: 12, paddingTop: 8, backgroundColor: C.white, borderTopWidth: 1, borderTopColor: C.line },
  input: { flex: 1, minHeight: 44, maxHeight: 120, borderRadius: 14, borderWidth: 1.5, borderColor: C.edge, paddingHorizontal: 12, paddingVertical: 10, fontSize: 15, color: C.ink },
  send: { width: 44, height: 44, borderRadius: 22, backgroundColor: C.primary, alignItems: 'center', justifyContent: 'center' },
});

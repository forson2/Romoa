import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Image, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { api, errorMessage, mediaUrl } from '../../src/api';
import { dialog } from '../../src/dialog';
import { HELP_KIND } from '../../src/helpdesk';
import { ago } from '../../src/kit';
import type { HelpTicket } from '../../src/types';
import { C, ErrorState, Loading, PressableScale, RoundButton, T, haptic, smooth } from '../../src/ui';

export default function HelpThread() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const [t, setT] = useState<HelpTicket | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const scroll = useRef<ScrollView>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const x = await api.helpTicket(Number(id));
      setT(x);
      // The "Romoa answered" notification for the newest answer is now read.
      const answer = [...x.messages].reverse().find((m) => m.from_staff);
      if (answer) api.markRead([`help:${x.id}:${answer.id}`]).catch(() => undefined);
    } catch (e) {
      setError(errorMessage(e));
    }
  }, [id]);
  useEffect(() => {
    load();
  }, [load]);

  const send = async () => {
    const text = draft.trim();
    if (!text || !t) return;
    setBusy(true);
    try {
      const x = await api.helpSend(t.id, text);
      haptic.firm();
      smooth();
      setT(x);
      setDraft('');
      setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 50);
    } catch (e) {
      dialog("Couldn't send", errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  if (!t) return error ? <ErrorState message={error} onRetry={load} /> : <Loading />;

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: C.page }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={[styles.head, { paddingTop: insets.top + 12 }]}>
        <RoundButton icon="chevron-back" label="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/help' as never))} />
        <View style={{ flex: 1 }}>
          <T size={17} weight="700" lines={1}>
            {t.subject}
          </T>
          <T size={12} color={C.muted}>
            {t.mode === 'complaint' ? `Complaint · ${t.topic || HELP_KIND[t.kind].label}` : HELP_KIND[t.kind].label}
            {t.booking_ref ? ` · ${t.booking_ref}` : ''} · {t.status === 'solved' ? 'Solved' : t.messages.some((m) => m.from_staff) ? 'Looking into it' : 'Received'}
          </T>
        </View>
      </View>
      <ScrollView ref={scroll} contentContainerStyle={{ padding: 20, gap: 10 }} onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: false })}>
        {t.mode === 'complaint' && (t.photos.length || t.wants || t.urgent) ? (
          <View style={styles.facts}>
            {t.urgent ? (
              <T size={12} weight="700" color={C.redDark}>
                URGENT · the Romoa team sees this first
              </T>
            ) : null}
            {t.wants ? (
              <T size={13} color={C.muted}>
                You asked for: <T size={13} weight="700">{t.wants}</T>
              </T>
            ) : null}
            {t.photos.length ? (
              <View style={{ flexDirection: 'row', gap: 8 }}>
                {t.photos.map((p) => (
                  <Image key={p} source={{ uri: mediaUrl(p) }} style={styles.photo} accessibilityLabel="Photo you sent" />
                ))}
              </View>
            ) : null}
          </View>
        ) : null}
        {t.messages.map((m) => (
          <View key={m.id} style={[styles.bubble, m.from_staff ? styles.staff : styles.mine]}>
            <T size={12} weight="700" color={m.from_staff ? C.primary : 'rgba(255,255,255,0.85)'}>
              {m.from_staff ? m.who : 'You'} · {ago(m.at)}
            </T>
            <T size={15} color={m.from_staff ? C.ink : C.white}>
              {m.body}
            </T>
          </View>
        ))}
        {!t.messages.some((m) => m.from_staff) ? (
          <T size={13} color={C.muted} style={{ textAlign: 'center', marginTop: 8 }}>
            We got your question. You'll get a notification and an email when we answer.
          </T>
        ) : null}
      </ScrollView>
      <View style={[styles.composer, { paddingBottom: Math.max(insets.bottom, 12) }]}>
        <TextInput
          value={draft}
          onChangeText={setDraft}
          placeholder={t.status === 'solved' ? 'Write again to open it again' : 'Write a reply'}
          placeholderTextColor={C.faint}
          multiline
          style={styles.input}
          accessibilityLabel="Reply"
        />
        <PressableScale onPress={send} disabled={!draft.trim() || busy} accessibilityRole="button" accessibilityLabel="Send" style={styles.send}>
          <Ionicons name="send" size={18} color={C.white} />
        </PressableScale>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 20, paddingBottom: 12, borderBottomWidth: 1, borderBottomColor: C.line, backgroundColor: C.white },
  facts: { padding: 12, borderRadius: 16, backgroundColor: C.white, borderWidth: 1, borderColor: C.line, gap: 8 },
  photo: { width: 64, height: 64, borderRadius: 12, backgroundColor: C.line },
  bubble: { maxWidth: '86%', padding: 12, borderRadius: 18, gap: 4 },
  staff: { alignSelf: 'flex-start', backgroundColor: C.white, borderWidth: 1, borderColor: C.line },
  mine: { alignSelf: 'flex-end', backgroundColor: C.primary },
  composer: { flexDirection: 'row', alignItems: 'flex-end', gap: 10, paddingHorizontal: 16, paddingTop: 10, backgroundColor: C.white, borderTopWidth: 1, borderTopColor: C.line },
  input: { flex: 1, minHeight: 44, maxHeight: 120, borderRadius: 22, backgroundColor: C.page, paddingHorizontal: 16, paddingTop: 12, fontSize: 15, color: C.ink },
  send: { width: 44, height: 44, borderRadius: 22, backgroundColor: C.primary, alignItems: 'center', justifyContent: 'center' },
});

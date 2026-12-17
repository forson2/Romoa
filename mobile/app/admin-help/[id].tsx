import { useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Image, Linking, ScrollView, StyleSheet, View } from 'react-native';

import { AdminBack, AdminScreen, Field, O, OButton, OCard, Pill, Tag, when } from '../../src/admin';
import { api, errorMessage, mediaUrl } from '../../src/api';
import { dialog } from '../../src/dialog';
import { HELP_KIND, SAVED_ANSWERS } from '../../src/helpdesk';
import type { AdminHelpDetail } from '../../src/types';
import { ErrorState, Skeleton, T, haptic, smooth, useToast } from '../../src/ui';

export default function HelpTicket() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const toast = useToast();
  const [t, setT] = useState<AdminHelpDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    try {
      setT(await api.admin.helpTicket(Number(id)));
    } catch (e) {
      setError(errorMessage(e));
    }
  }, [id]);
  useEffect(() => {
    load();
  }, [load]);

  const run = async (fn: () => Promise<AdminHelpDetail>, done: string) => {
    setBusy(true);
    try {
      const x = await fn();
      haptic.success();
      smooth();
      setT(x);
      setDraft('');
      toast(done);
    } catch (e) {
      dialog("Couldn't send", errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  if (!t) {
    return (
      <AdminScreen bottomSpace={40}>
        <AdminBack title="Question" />
        {error ? <ErrorState message={error} onRetry={load} /> : <Skeleton style={{ height: 240, margin: 20 }} />}
      </AdminScreen>
    );
  }

  const k = HELP_KIND[t.kind];
  return (
    <AdminScreen bottomSpace={40}>
      <AdminBack title={t.subject} sub={`${t.name} · ${t.who} · ${t.email}`} right={<Tag label={t.status === 'open' ? 'Open' : 'Solved'} tone={t.status === 'open' ? 'blue' : 'green'} />} />
      <View style={{ padding: 20, gap: 16 }}>
        {t.mode === 'complaint' ? (
          <OCard style={{ padding: 16, gap: 10 }}>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              {t.urgent ? <Tag label="URGENT" tone="red" /> : null}
              <Tag label={`Complaint · ${t.topic || k.label}`} tone="red" />
              {t.about ? <Tag label={`About: ${t.about}`} tone="grey" /> : null}
            </View>
            {t.wants ? (
              <View style={styles.wants}>
                <T size={13} color={O.amber}>
                  They want
                </T>
                <T size={13} weight="700" color={O.amber}>
                  {t.wants}
                </T>
              </View>
            ) : null}
            {t.photos.length ? (
              <View style={{ flexDirection: 'row', gap: 8 }}>
                {t.photos.map((p) => (
                  <Image key={p} source={{ uri: mediaUrl(p) }} style={styles.photo} accessibilityLabel="Photo they sent" />
                ))}
              </View>
            ) : null}
            {t.phone ? (
              <OButton tone="blue" icon="call" label={`Call ${t.name.split(' ')[0]}`} onPress={() => Linking.openURL(`tel:${t.phone.replace(/[^\d+]/g, '')}`)} />
            ) : null}
            {t.booking_ref ? (
              <T size={12} color={O.muted}>
                Money for {t.booking_ref} stays with Romoa while this complaint is open, if it came from the guest. Payouts skip it.
              </T>
            ) : null}
          </OCard>
        ) : null}
        <View style={{ flexDirection: 'row', gap: 6 }}>
          <Tag label={k.label} tone={k.tone} />
          {t.booking_ref ? <Tag label={t.booking_ref} tone="grey" /> : null}
          {t.assigned_name ? <Tag label={t.assigned_to_me ? 'Yours' : `With ${t.assigned_name.split(' ')[0]}`} tone="grey" /> : null}
        </View>
        <OCard style={{ padding: 16, gap: 10 }}>
          {t.messages.map((m) => (
            <View key={m.id} style={[styles.bubble, m.from_staff ? styles.staff : styles.them]}>
              <T size={12} weight="700" color={m.from_staff ? 'rgba(255,255,255,0.85)' : O.muted}>
                {m.who} · {when(m.at)}
              </T>
              <T size={14} color={m.from_staff ? O.white : O.ink}>
                {m.body}
              </T>
            </View>
          ))}
        </OCard>
        {t.status === 'open' ? (
          <OCard style={{ padding: 16, gap: 12 }}>
            <T size={12} weight="600" color={O.muted}>
              SAVED ANSWERS
            </T>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              {SAVED_ANSWERS.map((a) => (
                <Pill key={a.label} small label={a.label} on={false} onPress={() => setDraft(a.text)} />
              ))}
            </ScrollView>
            <Field label="YOUR REPLY" value={draft} onChangeText={setDraft} multiline placeholder={`Write to ${t.name.split(' ')[0]}…`} />
            <OButton
              label="Send reply"
              icon="send"
              disabled={!draft.trim()}
              busy={busy}
              onPress={() => run(() => api.admin.helpReply(t.id, draft.trim(), false), 'Reply sent')}
            />
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <OButton
                flex={1}
                tone="greenSoft"
                label={draft.trim() ? 'Send and solve' : 'Mark solved'}
                busy={busy}
                onPress={() =>
                  run(
                    () => (draft.trim() ? api.admin.helpReply(t.id, draft.trim(), true) : api.admin.helpStatus(t.id, true)),
                    'Marked solved',
                  )
                }
              />
              {!t.assigned_to_me ? (
                <OButton flex={1} tone="soft" label="Take it" busy={busy} onPress={() => run(() => api.admin.helpTake(t.id), 'It is yours now')} />
              ) : null}
            </View>
          </OCard>
        ) : (
          <OButton tone="soft" label="Open it again" busy={busy} onPress={() => run(() => api.admin.helpStatus(t.id, false), 'Opened again')} />
        )}
      </View>
    </AdminScreen>
  );
}

const styles = StyleSheet.create({
  wants: { flexDirection: 'row', justifyContent: 'space-between', padding: 10, borderRadius: 12, backgroundColor: O.amberBg },
  photo: { width: 64, height: 64, borderRadius: 12, backgroundColor: O.fill },
  bubble: { maxWidth: '88%', padding: 12, borderRadius: 16, gap: 4 },
  them: { alignSelf: 'flex-start', backgroundColor: O.fill },
  staff: { alignSelf: 'flex-end', backgroundColor: O.blue },
});

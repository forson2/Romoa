// Send a message from Romoa to all travellers, all businesses, or everyone. It shows at the top of their inbox.
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { AdminBack, AdminScreen, Label, O, OButton, OCard, OSeg, Tag, type Tone, when } from '../../src/admin';
import { api, errorMessage } from '../../src/api';
import { dialog } from '../../src/dialog';
import type { RomoaAudience, RomoaMessageAdmin } from '../../src/types';
import { FadeIn, PressableScale, T, haptic, smooth, useToast } from '../../src/ui';

const WHO: Record<RomoaAudience, { label: string; tag: string; tone: Tone }> = {
  travellers: { label: 'All travellers', tag: 'Travellers', tone: 'blue' },
  businesses: { label: 'All businesses', tag: 'Businesses', tone: 'amber' },
  everyone: { label: 'Everyone', tag: 'Everyone', tone: 'green' },
};

export default function Broadcast() {
  const toast = useToast();
  const [audience, setAudience] = useState<RomoaAudience>('travellers');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [reach, setReach] = useState<Record<RomoaAudience, number> | null>(null);
  const [sent, setSent] = useState<RomoaMessageAdmin[]>([]);
  const [busy, setBusy] = useState(false);

  useFocusEffect(
    useCallback(() => {
      api.admin.romoaReach().then(setReach).catch(() => undefined);
      api.admin.romoaMessages().then(setSent).catch(() => undefined);
    }, []),
  );

  const n = reach?.[audience] ?? 0;
  const ok = title.trim().length >= 3 && body.trim().length >= 1;

  const send = () =>
    dialog(
      `Send to ${WHO[audience].label.toLowerCase()} (${n} ${n === 1 ? 'person' : 'people'})?`,
      'It shows at the top of their inbox and in their notifications. You can take it back later, but people who already opened it have seen it.',
      [
        { text: 'Not yet', style: 'cancel' },
        {
          text: 'Send',
          onPress: async () => {
            setBusy(true);
            try {
              const m = await api.admin.sendRomoaMessage({ audience, title: title.trim(), body: body.trim() });
              haptic.success();
              smooth();
              setSent((s) => [m, ...s]);
              setTitle('');
              setBody('');
              toast(`Sent to ${m.reach} ${m.reach === 1 ? 'person' : 'people'}`);
            } catch (e) {
              dialog("Couldn't send", errorMessage(e));
            } finally {
              setBusy(false);
            }
          },
        },
      ],
      'mail',
    );

  const takeBack = (m: RomoaMessageAdmin) =>
    dialog('Take this message back?', `“${m.title}” disappears from every inbox. ${m.reads} ${m.reads === 1 ? 'person has' : 'people have'} already opened it.`, [
      { text: 'Keep it', style: 'cancel' },
      {
        text: 'Take back',
        style: 'destructive',
        onPress: async () => {
          try {
            const w = await api.admin.withdrawRomoaMessage(m.id);
            smooth();
            setSent((s) => s.map((x) => (x.id === w.id ? w : x)));
            toast('Taken back');
          } catch (e) {
            dialog("Couldn't take it back", errorMessage(e));
          }
        },
      },
    ]);

  return (
    <AdminScreen>
      <AdminBack title="Message everyone" sub="Goes to the top of their inbox" onBack={() => router.navigate('/admin/more' as never)} />
      <View style={{ padding: 20, gap: 16 }}>
        <OCard style={{ padding: 18, gap: 14 }}>
          <Label>WHO GETS IT</Label>
          <OSeg
            options={[
              { key: 'travellers', label: `Travellers${reach ? ` · ${reach.travellers}` : ''}` },
              { key: 'businesses', label: `Businesses${reach ? ` · ${reach.businesses}` : ''}` },
              { key: 'everyone', label: `Everyone${reach ? ` · ${reach.everyone}` : ''}` },
            ]}
            value={audience}
            onChange={setAudience}
          />
          <Label>TITLE</Label>
          <TextInput
            value={title}
            onChangeText={(v) => setTitle(v.slice(0, 80))}
            placeholder="e.g. 24 new destinations are open"
            placeholderTextColor={O.faint}
            accessibilityLabel="Title"
            style={[styles.input, { minHeight: 48 }]}
          />
          <Label>MESSAGE</Label>
          <TextInput
            value={body}
            onChangeText={(v) => setBody(v.slice(0, 2000))}
            multiline
            placeholder="What you want them to know, and what to do next."
            placeholderTextColor={O.faint}
            accessibilityLabel="Message"
            style={styles.input}
          />
          <T size={12} color={O.muted} style={{ alignSelf: 'flex-end' }}>
            {body.length} / 2000
          </T>
          <Label>IN THEIR INBOX</Label>
          <View style={styles.preview}>
            <View style={styles.app}>
              <T size={14} weight="700" color={O.white}>
                R
              </T>
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <View style={{ flexDirection: 'row' }}>
                <T size={13} weight="700" style={{ flex: 1 }} lines={1}>
                  {title.trim() || 'Your title'}
                </T>
                <T size={11} color={O.muted}>
                  now
                </T>
              </View>
              <T size={13} color={O.ink} lines={2}>
                {body.trim() || 'Your message shows here.'}
              </T>
            </View>
          </View>
          <OButton
            big
            icon="send"
            label={ok ? `Send to ${n} ${n === 1 ? 'person' : 'people'}` : 'Write a title and a message'}
            disabled={!ok || n === 0}
            busy={busy}
            onPress={send}
          />
        </OCard>

        {sent.length ? (
          <FadeIn>
            <OCard style={{ padding: 18, gap: 4 }}>
              <T size={16} weight="700" style={{ marginBottom: 6 }}>
                Sent before
              </T>
              {sent.map((m, i) => {
                const gone = m.withdrawn_at != null;
                return (
                  <View key={m.id} style={[styles.row, i ? styles.line : null, gone ? { opacity: 0.55 } : null]}>
                    <View style={{ flex: 1, gap: 3 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                        <Tag label={WHO[m.audience].tag} tone={WHO[m.audience].tone} />
                        {gone ? <Tag label="Taken back" tone="grey" /> : null}
                      </View>
                      <T size={14} weight="700" lines={1}>
                        {m.title}
                      </T>
                      <T size={13} color={O.muted} lines={2}>
                        {m.body}
                      </T>
                      <T size={12} color={O.muted}>
                        {when(m.sent_at)} · {m.reads} of {m.reach} opened{m.sent_by ? ` · ${m.sent_by.split(' ')[0]}` : ''}
                      </T>
                    </View>
                    {!gone ? (
                      <PressableScale onPress={() => takeBack(m)} accessibilityRole="button" accessibilityLabel={`Take back ${m.title}`} style={styles.back}>
                        <T size={12} weight="700" color={O.red}>
                          Take back
                        </T>
                      </PressableScale>
                    ) : null}
                  </View>
                );
              })}
            </OCard>
          </FadeIn>
        ) : null}
      </View>
    </AdminScreen>
  );
}

const styles = StyleSheet.create({
  input: { minHeight: 120, borderRadius: 14, backgroundColor: O.fill, padding: 14, fontSize: 15, color: O.ink, textAlignVertical: 'top' },
  preview: { flexDirection: 'row', gap: 10, padding: 12, borderRadius: 18, backgroundColor: O.fill },
  app: { width: 34, height: 34, borderRadius: 10, backgroundColor: O.blue, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12 },
  line: { borderTopWidth: 1, borderTopColor: O.line },
  back: { minHeight: 36, paddingHorizontal: 12, borderRadius: 10, backgroundColor: O.redBg, justifyContent: 'center' },
});

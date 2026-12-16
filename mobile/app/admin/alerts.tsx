import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ScrollView, StyleSheet, TextInput, View } from 'react-native';

import { AdminBack, AdminScreen, Label, O, OButton, OCard, OSeg, Pill, Tag, type Tone, when } from '../../src/admin';
import { api, errorMessage } from '../../src/api';
import { dialog } from '../../src/dialog';
import type { AdminDestRow, AlertKind, AlertOut, AlertReach } from '../../src/types';
import { FadeIn, PressableScale, T, haptic, smooth, useToast } from '../../src/ui';

const KINDS: Record<AlertKind, { title: string; tone: Tone; icon: string }> = {
  safety: { title: 'Safety alert', tone: 'red', icon: '⚠️' },
  weather: { title: 'Weather', tone: 'blue', icon: '🌧' },
  info: { title: 'Good to know', tone: 'green', icon: 'ℹ️' },
};

export default function Alerts() {
  const toast = useToast();
  const [kind, setKind] = useState<AlertKind>('weather');
  const [places, setPlaces] = useState<AdminDestRow[]>([]);
  const [slug, setSlug] = useState<string | null>(null);
  const [reach, setReach] = useState<AlertReach | null>(null);
  const [who, setWho] = useState({ now: true, soon: true, biz: false });
  const [text, setText] = useState('');
  const [sent, setSent] = useState<AlertOut[]>([]);
  const [busy, setBusy] = useState(false);

  useFocusEffect(
    useCallback(() => {
      api.admin
        .destinations()
        .then((d) => {
          const shown = d.filter((x) => x.status !== 'draft');
          setPlaces(shown);
          setSlug((s) => s ?? shown[0]?.slug ?? null);
        })
        .catch(() => undefined);
      api.admin.alerts().then(setSent).catch(() => undefined);
    }, []),
  );

  useEffect(() => {
    if (!slug) return;
    setReach(null);
    api.admin.alertReach(slug).then(setReach).catch(() => undefined);
  }, [slug]);

  const city = places.find((p) => p.slug === slug)?.name ?? '';
  const n = reach ? (who.now ? reach.now : 0) + (who.soon ? reach.soon : 0) + (who.biz ? reach.biz : 0) : 0;
  const ok = !!slug && (who.now || who.soon || who.biz) && text.trim().length >= 10;
  const templates = [
    ['Heavy rain', `Heavy rain expected in ${city} this afternoon. Outdoor plans may move. Check your bookings in Romoa.`],
    ['Road or ferry delays', `Delays on ferries and main roads in ${city} today. Leave extra time for transfers.`],
    ['Public holiday', `Public holiday in ${city} tomorrow. Many shops close early; places you booked stay open.`],
  ];

  const send = () =>
    dialog(
      `Send to ${n} ${n === 1 ? 'person' : 'people'} in ${city}?`,
      'It shows on their phone and at the top of Romoa Home for a day. Businesses also get it by email.',
      [
        { text: 'Not yet', style: 'cancel' },
        {
          text: 'Send',
          onPress: async () => {
            setBusy(true);
            try {
              const a = await api.admin.sendAlert({ destination_slug: slug as string, kind, body: text.trim(), to_now: who.now, to_soon: who.soon, to_biz: who.biz });
              haptic.success();
              smooth();
              setSent((s) => [a, ...s]);
              setText('');
              toast(`Sent to ${a.reach} people in ${a.destination}`);
            } catch (e) {
              dialog("Couldn't send", errorMessage(e));
            } finally {
              setBusy(false);
            }
          },
        },
      ],
      'megaphone',
    );

  return (
    <AdminScreen>
      <AdminBack title="Travel alerts" sub="Tell people in a city what they need to know" onBack={() => router.navigate('/admin/more' as never)} />
      <View style={{ padding: 20, gap: 16 }}>
        <OCard style={{ padding: 18, gap: 14 }}>
          <Label>KIND OF ALERT</Label>
          <OSeg
            options={[
              { key: 'safety', label: 'Safety' },
              { key: 'weather', label: 'Weather' },
              { key: 'info', label: 'Good to know' },
            ]}
            value={kind}
            onChange={setKind}
          />
          <Label>WHERE</Label>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            {places.map((p) => (
              <Pill key={p.slug} label={p.name} on={p.slug === slug} onPress={() => setSlug(p.slug)} />
            ))}
          </ScrollView>
          <Label>WHO GETS IT</Label>
          {(
            [
              ['now', 'Travellers there now', reach?.now],
              ['soon', 'Arriving in the next 7 days', reach?.soon],
              ['biz', 'Businesses there', reach?.biz],
            ] as const
          ).map(([k, label, count]) => {
            const on = who[k];
            return (
              <PressableScale
                key={k}
                haptic="select"
                onPress={() => setWho((w) => ({ ...w, [k]: !w[k] }))}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: on }}
                style={styles.check}
              >
                <View style={[styles.box, on ? { backgroundColor: O.blue, borderColor: O.blue } : null]}>
                  {on ? <Ionicons name="checkmark" size={16} color={O.white} /> : null}
                </View>
                <T size={14} weight="600" style={{ flex: 1 }}>
                  {label}
                </T>
                <T size={14} weight="700" color={O.muted}>
                  {count ?? '–'}
                </T>
              </PressableScale>
            );
          })}
          <Label>MESSAGE</Label>
          <TextInput
            value={text}
            onChangeText={(v) => setText(v.slice(0, 180))}
            multiline
            placeholder="What people need to know, and what to do."
            placeholderTextColor={O.faint}
            accessibilityLabel="Message"
            style={styles.input}
          />
          <T size={12} color={O.muted} style={{ alignSelf: 'flex-end' }}>
            {text.length} / 180
          </T>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            {templates.map(([l, t]) => (
              <Pill key={l} small label={l} on={false} onPress={() => setText(t)} />
            ))}
          </ScrollView>
          <Label>ON THEIR PHONE</Label>
          <View style={styles.preview}>
            <View style={styles.app}>
              <T size={14} weight="700" color={O.white}>
                R
              </T>
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <View style={{ flexDirection: 'row' }}>
                <T size={13} weight="700" style={{ flex: 1 }}>
                  Romoa · {KINDS[kind].title}
                </T>
                <T size={11} color={O.muted}>
                  now
                </T>
              </View>
              <T size={13} color={O.ink}>
                {text.trim() || 'Your message shows here.'}
              </T>
            </View>
          </View>
          <OButton
            big
            icon="megaphone"
            label={ok ? `Send to ${n} ${n === 1 ? 'person' : 'people'}` : 'Choose who gets it and write a message'}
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
              {sent.map((a, i) => (
                <View key={a.id} style={[styles.row, i ? styles.line : null]}>
                  <Tag label={KINDS[a.kind].title} tone={KINDS[a.kind].tone} />
                  <View style={{ flex: 1, gap: 2 }}>
                    <T size={14} weight="600" lines={2}>
                      {a.body}
                    </T>
                    <T size={12} color={O.muted}>
                      {a.destination} · {when(a.created_at)} · {a.reach} people{a.sent_by ? ` · ${a.sent_by.split(' ')[0]}` : ''}
                    </T>
                  </View>
                  <T size={12} weight="700" color={O.green}>
                    {a.read_pct == null ? '' : `${a.read_pct}% read`}
                  </T>
                </View>
              ))}
            </OCard>
          </FadeIn>
        ) : null}
      </View>
    </AdminScreen>
  );
}

const styles = StyleSheet.create({
  check: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44 },
  box: { width: 24, height: 24, borderRadius: 8, borderWidth: 2, borderColor: '#CBD5E1', alignItems: 'center', justifyContent: 'center' },
  input: { minHeight: 96, borderRadius: 14, backgroundColor: O.fill, padding: 14, fontSize: 15, color: O.ink, textAlignVertical: 'top' },
  preview: { flexDirection: 'row', gap: 10, padding: 12, borderRadius: 18, backgroundColor: O.fill },
  app: { width: 34, height: 34, borderRadius: 10, backgroundColor: O.blue, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10 },
  line: { borderTopWidth: 1, borderTopColor: O.line },
});

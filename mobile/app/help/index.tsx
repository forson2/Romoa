// Ask Romoa for help, and see your earlier questions. Works for travellers and businesses.
import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { api, errorMessage } from '../../src/api';
import { useAuth } from '../../src/auth';
import { dialog } from '../../src/dialog';
import { HELP_KIND } from '../../src/helpdesk';
import { ago } from '../../src/kit';
import type { HelpKind, HelpTicket } from '../../src/types';
import { Button, C, Card, Chip, ErrorState, FadeIn, H1, PressableScale, RoundButton, Screen, Skeleton, T, haptic, smooth } from '../../src/ui';

export default function HelpHome() {
  const { user } = useAuth();
  const business = user?.role === 'business';
  const [list, setList] = useState<HelpTicket[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [kind, setKind] = useState<HelpKind>('booking');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [ref, setRef] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    try {
      const l = await api.helpList();
      smooth();
      setList(l);
    } catch (e) {
      setError(errorMessage(e));
    }
  }, []);
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const kinds: HelpKind[] = business ? ['booking', 'payment', 'listing', 'account', 'other'] : ['booking', 'payment', 'account', 'other'];
  const ok = subject.trim().length >= 3 && body.trim().length >= 2;

  const send = async () => {
    setBusy(true);
    try {
      const t = await api.helpAsk({ kind, subject: subject.trim(), body: body.trim(), booking_ref: ref.trim() });
      haptic.success();
      setSubject('');
      setBody('');
      setRef('');
      router.push(`/help/${t.id}` as never);
    } catch (e) {
      dialog("Couldn't send", errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen background={C.page} bottomSpace={40}>
      <View style={{ paddingHorizontal: 24, gap: 18 }}>
        <RoundButton icon="chevron-back" label="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace(business ? '/business' : '/'))} />
        <View style={{ gap: 6 }}>
          <H1>Help from Romoa</H1>
          <T size={15} color={C.muted}>
            Ask anything about a booking, a payment or your account. A real person answers, usually within the hour.
          </T>
        </View>

        <Card style={{ padding: 16, gap: 12 }}>
          <T size={16} weight="700">
            Ask a question
          </T>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {kinds.map((k) => (
              <Chip key={k} label={HELP_KIND[k].label} on={kind === k} onPress={() => setKind(k)} />
            ))}
          </View>
          <TextInput value={subject} onChangeText={(v) => setSubject(v.slice(0, 120))} placeholder="In a few words, e.g. Can I change my dates?" placeholderTextColor={C.faint} style={styles.input} accessibilityLabel="Subject" />
          <TextInput
            value={body}
            onChangeText={(v) => setBody(v.slice(0, 2000))}
            placeholder="Tell us more"
            placeholderTextColor={C.faint}
            multiline
            style={[styles.input, { minHeight: 110, textAlignVertical: 'top', paddingTop: 12 }]}
            accessibilityLabel="Your question"
          />
          {kind === 'booking' || kind === 'payment' ? (
            <TextInput value={ref} onChangeText={(v) => setRef(v.toUpperCase().slice(0, 20))} placeholder="Booking number (optional), e.g. RM-5390" placeholderTextColor={C.faint} autoCapitalize="characters" style={styles.input} accessibilityLabel="Booking number" />
          ) : null}
          <Button title="Send to Romoa" icon="send" onPress={send} loading={busy} disabled={!ok} />
          <T size={12} color={C.muted}>
            In danger right now? Use SOS on the Safety page or call the local emergency number.
          </T>
        </Card>

        {error && !list ? (
          <ErrorState message={error} onRetry={load} />
        ) : !list ? (
          <Skeleton style={{ height: 120 }} />
        ) : list.length ? (
          <View style={{ gap: 10 }}>
            <T size={17} weight="700">
              Your questions
            </T>
            {list.map((t, i) => (
              <FadeIn key={t.id} index={i}>
                <PressableScale onPress={() => router.push(`/help/${t.id}` as never)} scaleTo={0.98} accessibilityRole="button" accessibilityLabel={t.subject}>
                  <Card style={styles.row}>
                    <View style={[styles.icon, { backgroundColor: t.status === 'solved' ? C.greenSoft : t.last_from_staff ? C.soft : '#F1F5F9' }]}>
                      <Ionicons
                        name={t.status === 'solved' ? 'checkmark' : t.last_from_staff ? 'chatbubble-ellipses' : 'time-outline'}
                        size={18}
                        color={t.status === 'solved' ? C.green : t.last_from_staff ? C.primary : C.muted}
                      />
                    </View>
                    <View style={{ flex: 1, gap: 2 }}>
                      <T size={15} weight="700" lines={1}>
                        {t.subject}
                      </T>
                      <T size={12} color={t.last_from_staff && t.status === 'open' ? C.primary : C.muted} weight={t.last_from_staff && t.status === 'open' ? '700' : '400'}>
                        {t.status === 'solved' ? 'Solved' : t.last_from_staff ? 'Romoa answered' : 'Waiting for Romoa'} · {ago(t.last_at)}
                      </T>
                    </View>
                    <Ionicons name="chevron-forward" size={18} color={C.slate} />
                  </Card>
                </PressableScale>
              </FadeIn>
            ))}
          </View>
        ) : null}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  input: { minHeight: 50, borderRadius: 14, borderWidth: 1.5, borderColor: C.line, backgroundColor: C.white, paddingHorizontal: 14, fontSize: 15, color: C.ink },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14 },
  icon: { width: 40, height: 40, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
});

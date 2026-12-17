// Help & complaints: tell Romoa about a problem, or ask a question, and follow your cases. Travellers and businesses.
import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { api, errorMessage } from '../../src/api';
import { useAuth } from '../../src/auth';
import { Switch } from '../../src/toolsKit';
import { shortDates } from '../../src/business';
import { dialog } from '../../src/dialog';
import { PhotoPicker } from '../../src/disputePhotos';
import { HELP_KIND } from '../../src/helpdesk';
import { ago } from '../../src/kit';
import type { HelpKind, HelpMode, HelpTicket } from '../../src/types';
import { Button, C, Card, Chip, ErrorState, FadeIn, H1, PressableScale, RoundButton, Screen, Skeleton, T, haptic, smooth } from '../../src/ui';

type Topic = { label: string; kind: HelpKind };
const TOPICS: Record<'traveller' | 'business', Topic[]> = {
  traveller: [
    { label: 'A place I booked', kind: 'booking' },
    { label: 'A payment', kind: 'payment' },
    { label: 'A booking', kind: 'booking' },
    { label: 'Safety', kind: 'other' },
    { label: 'Another traveller', kind: 'other' },
    { label: 'The app', kind: 'account' },
    { label: 'Something else', kind: 'other' },
  ],
  business: [
    { label: 'A guest', kind: 'booking' },
    { label: 'A payment', kind: 'payment' },
    { label: 'A booking', kind: 'booking' },
    { label: 'My listing', kind: 'listing' },
    { label: 'Safety', kind: 'other' },
    { label: 'The app', kind: 'account' },
    { label: 'Something else', kind: 'other' },
  ],
};
const WANTS = {
  traveller: ['A refund', 'Romoa talks to the place', 'Just letting you know'],
  business: ['Romoa talks to the guest', 'Pay me for damage', 'Just letting you know'],
};
const STEPS = ['Received', 'Looking into it', 'Solved'];

interface BookingChoice {
  ref: string;
  label: string;
  sub: string;
}

export default function HelpHome() {
  const { user } = useAuth();
  const business = user?.role === 'business';
  const who = business ? 'business' : 'traveller';
  const [list, setList] = useState<HelpTicket[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [mode, setMode] = useState<HelpMode>('complaint');
  const [topic, setTopic] = useState(0);
  const [bookings, setBookings] = useState<BookingChoice[]>([]);
  const [ref, setRef] = useState('');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [photos, setPhotos] = useState<string[]>([]);
  const [want, setWant] = useState(0);
  const [urgent, setUrgent] = useState(false);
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
  // Recent bookings to pick from, so nobody has to type a booking number.
  useEffect(() => {
    (async () => {
      try {
        if (business) {
          const b = await api.biz.bookings();
          setBookings(b.slice(0, 4).map((x) => ({ ref: x.ref, label: `${x.guest_name} · ${x.room_name}`, sub: `${shortDates(x.check_in, x.check_out)} · ${x.ref}` })));
        } else {
          const b = await api.bookings();
          setBookings(b.slice(0, 4).map((x) => ({ ref: x.ref, label: `${x.business_name} · ${x.room_name}`, sub: `${shortDates(x.check_in, x.check_out)} · ${x.ref}` })));
        }
      } catch {
        // No bookings to show; the person can still write without one.
      }
    })();
  }, [business]);

  const complaint = mode === 'complaint';
  const t = TOPICS[who][topic];
  const ok = subject.trim().length >= 3 && body.trim().length >= 2;

  const send = async () => {
    setBusy(true);
    try {
      const x = await api.helpAsk({
        kind: t.kind,
        subject: subject.trim(),
        body: body.trim(),
        booking_ref: ref,
        mode,
        topic: t.label,
        wants: complaint ? WANTS[who][want] : '',
        urgent: complaint && urgent,
        photos: complaint ? photos : [],
      });
      haptic.success();
      setSubject('');
      setBody('');
      setRef('');
      setPhotos([]);
      setUrgent(false);
      router.push(`/help/${x.id}` as never);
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
          <H1>Help & complaints</H1>
          <T size={15} color={C.muted}>
            Tell Romoa about a problem, or ask anything. A real person answers, usually within 2 hours.
          </T>
        </View>

        <View style={styles.modes}>
          {(
            [
              ['complaint', 'warning-outline', 'Make a complaint', 'Something went wrong', C.redSoft, '#F87171'],
              ['question', 'chatbubble-ellipses-outline', 'Ask a question', 'Not sure how something works', C.soft, C.primary],
            ] as const
          ).map(([key, icon, title, sub, bg, line]) => {
            const on = mode === key;
            return (
              <PressableScale
                key={key}
                onPress={() => setMode(key)}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                outerStyle={{ flex: 1 }}
                style={[styles.mode, on ? { backgroundColor: bg, borderColor: line } : null]}
              >
                <Ionicons name={icon} size={24} color={on ? line : C.muted} />
                <T size={15} weight="700">
                  {title}
                </T>
                <T size={12} color={C.muted} style={{ lineHeight: 16 }}>
                  {sub}
                </T>
              </PressableScale>
            );
          })}
        </View>

        <Card style={{ padding: 16, gap: 14 }}>
          <T size={14} weight="700">
            {complaint ? 'What is it about?' : 'What is your question about?'}
          </T>
          <View style={styles.wrap}>
            {TOPICS[who].map((x, i) => (
              <Chip key={x.label} label={x.label} on={topic === i} onPress={() => setTopic(i)} />
            ))}
          </View>

          {bookings.length ? (
            <>
              <T size={14} weight="700">
                Which booking?
              </T>
              <View style={{ gap: 6 }}>
                {[...bookings, { ref: '', label: 'Not about a booking', sub: business ? 'Payouts, my account, the app…' : 'My account, the app…' }].map((b) => {
                  const on = ref === b.ref;
                  return (
                    <PressableScale key={b.ref || 'none'} onPress={() => setRef(b.ref)} scaleTo={0.98} accessibilityRole="radio" accessibilityState={{ selected: on }} style={[styles.booking, on ? styles.bookingOn : null]}>
                      <View style={{ flex: 1 }}>
                        <T size={14} weight="700" lines={1}>
                          {b.label}
                        </T>
                        <T size={12} color={C.faint}>
                          {b.sub}
                        </T>
                      </View>
                      <Ionicons name={on ? 'radio-button-on' : 'radio-button-off'} size={20} color={on ? C.primary : C.slate} />
                    </PressableScale>
                  );
                })}
              </View>
            </>
          ) : null}

          <TextInput
            value={subject}
            onChangeText={(v) => setSubject(v.slice(0, 120))}
            placeholder={complaint ? 'In a few words, e.g. No hot water in the room' : 'In a few words, e.g. How do refunds work?'}
            placeholderTextColor={C.faint}
            style={styles.input}
            accessibilityLabel="Subject"
          />
          <TextInput
            value={body}
            onChangeText={(v) => setBody(v.slice(0, 2000))}
            placeholder={complaint ? 'What happened? When, where, and who was there.' : 'Tell us more'}
            placeholderTextColor={C.faint}
            multiline
            style={[styles.input, { minHeight: 110, textAlignVertical: 'top', paddingTop: 12 }]}
            accessibilityLabel={complaint ? 'What happened' : 'Your question'}
          />

          {complaint ? (
            <>
              <T size={14} weight="700">
                Photos or screenshots{' '}
                <T size={14} color={C.faint}>
                  · up to 4
                </T>
              </T>
              <PhotoPicker photos={photos} onChange={setPhotos} />
              <T size={14} weight="700">
                What would make it right?
              </T>
              <View style={styles.wrap}>
                {WANTS[who].map((w, i) => (
                  <Chip key={w} label={w} on={want === i} onPress={() => setWant(i)} />
                ))}
              </View>
              <View style={[styles.urgent, urgent ? { backgroundColor: C.redSoft } : null]}>
                <View style={{ flex: 1 }}>
                  <T size={14} weight="700">
                    This is urgent
                  </T>
                  <T size={12} color={C.muted}>
                    {business
                      ? 'Safety, or a guest at your door right now. Urgent cases go to the top for the Romoa team.'
                      : 'You feel unsafe, or you have nowhere to sleep tonight. Urgent cases go to the top for the Romoa team.'}
                  </T>
                </View>
                <Switch on={urgent} onChange={setUrgent} label="This is urgent" danger />
              </View>
            </>
          ) : null}

          <Button title={complaint ? 'Send complaint' : 'Send question'} icon="send" kind={complaint ? 'danger' : 'primary'} onPress={send} loading={busy} disabled={!ok} />
          <T size={12} color={C.muted}>
            {complaint
              ? `Only the Romoa team sees this. ${business ? 'The guest' : 'The place'} sees only what Romoa decides to ask them.`
              : 'In danger right now? Use SOS on the Safety page or call the local emergency number.'}
          </T>
        </Card>

        {error && !list ? (
          <ErrorState message={error} onRetry={load} />
        ) : !list ? (
          <Skeleton style={{ height: 120 }} />
        ) : list.length ? (
          <View style={{ gap: 10 }}>
            <T size={17} weight="700">
              Your cases
            </T>
            {list.map((x, i) => {
              const step = x.status === 'solved' ? 2 : x.last_from_staff ? 1 : 0;
              return (
                <FadeIn key={x.id} index={i}>
                  <PressableScale onPress={() => router.push(`/help/${x.id}` as never)} scaleTo={0.98} accessibilityRole="button" accessibilityLabel={x.subject}>
                    <Card style={{ padding: 14, gap: 10 }}>
                      <View style={styles.between}>
                        <View style={{ flex: 1 }}>
                          <T size={11} weight="700" color={x.mode === 'complaint' ? C.redDark : C.primary}>
                            {x.mode === 'complaint' ? 'COMPLAINT' : 'QUESTION'} · {(x.topic || HELP_KIND[x.kind].label).toUpperCase()}
                            {x.urgent ? ' · URGENT' : ''}
                          </T>
                          <T size={15} weight="700" lines={1}>
                            {x.subject}
                          </T>
                        </View>
                        <T size={12} color={C.faint}>
                          {ago(x.last_at)}
                        </T>
                      </View>
                      <View style={styles.track}>
                        {STEPS.map((s, k) => (
                          <View key={s} style={{ flex: 1, gap: 4 }}>
                            <View style={{ height: 5, borderRadius: 3, backgroundColor: k <= step ? (step === 2 ? C.green : C.primary) : C.line }} />
                            <T size={11} weight="700" color={k <= step ? C.ink : C.slate}>
                              {s}
                            </T>
                          </View>
                        ))}
                      </View>
                      {x.last_from_staff && x.status === 'open' ? (
                        <T size={12} weight="700" color={C.primary}>
                          Romoa answered · tap to read
                        </T>
                      ) : null}
                    </Card>
                  </PressableScale>
                </FadeIn>
              );
            })}
          </View>
        ) : null}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  modes: { flexDirection: 'row', gap: 10 },
  mode: { padding: 14, borderRadius: 20, borderWidth: 2, borderColor: C.line, backgroundColor: C.white, gap: 6 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  input: { minHeight: 50, borderRadius: 14, borderWidth: 1.5, borderColor: C.line, backgroundColor: C.white, paddingHorizontal: 14, fontSize: 15, color: C.ink },
  booking: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 14, borderWidth: 1.5, borderColor: C.line, backgroundColor: C.white },
  bookingOn: { borderColor: C.primary, backgroundColor: C.soft },
  urgent: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 16, backgroundColor: C.bg },
  between: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 },
  track: { flexDirection: 'row', gap: 4 },
});

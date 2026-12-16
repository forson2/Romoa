// A traveller tells Romoa something went wrong with a paid booking, and follows what happens next.
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Image, StyleSheet, TextInput, View } from 'react-native';

import { api, errorMessage, mediaUrl } from '../../src/api';
import { dialog } from '../../src/dialog';
import { PhotoPicker } from '../../src/disputePhotos';
import { REASON } from '../../src/disputes';
import { money } from '../../src/format';
import type { DisputeReason } from '../../src/types';
import { Button, C, Card, Chip, ErrorState, FadeIn, H1, Loading, RoundButton, Screen, Segmented, T, haptic, smooth } from '../../src/ui';
import { useAsync } from '../../src/useAsync';

export default function DisputeScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const data = useAsync(async () => {
    const [booking, dispute] = await Promise.all([api.booking(id), api.dispute(id)]);
    return { booking, dispute };
  }, [id]);
  const [reason, setReason] = useState<DisputeReason | null>(null);
  const [ask, setAsk] = useState<'full' | 'part'>('full');
  const [amount, setAmount] = useState('');
  const [text, setText] = useState('');
  const [photos, setPhotos] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  if (data.loading) return <Loading />;
  if (data.error || !data.data) return <ErrorState message={data.error?.message ?? 'Booking not found.'} onRetry={() => data.reload()} />;
  const { booking: b, dispute: d } = data.data;
  const left = b.total_cents - b.refund_cents;
  const cents = Math.round(Number(amount.replace(/[^0-9.]/g, '')) * 100) || 0;
  const canOpen = ['held', 'checked_in', 'completed'].includes(b.status) && left > 0;
  const ok = !!reason && text.trim().length >= 10 && (ask === 'full' || (cents > 0 && cents <= left));

  const send = async () => {
    if (!reason) return;
    setBusy(true);
    try {
      await api.openDispute(b.id, { reason, ask, ask_cents: ask === 'part' ? cents : null, text: text.trim(), photos });
      haptic.success();
      smooth();
      data.reload(true);
    } catch (e) {
      dialog("Couldn't send", errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen background={C.page} bottomSpace={40}>
      <View style={{ paddingHorizontal: 20, gap: 18 }}>
        <RoundButton icon="chevron-back" label="Back" onPress={() => router.back()} />
        <View style={{ gap: 6 }}>
          <H1>{d ? 'Your problem report' : 'Something went wrong?'}</H1>
          <T size={15} color={C.muted}>
            {b.business_name} · {b.ref} · you paid {money(b.total_cents, b.currency)}
          </T>
        </View>

        {d ? (
          <>
            <FadeIn>
              <Card style={{ padding: 16, gap: 8 }}>
                <T size={13} weight="700" color={d.status === 'decided' ? C.green : C.primary}>
                  {d.status === 'decided' ? 'Romoa decided' : d.status === 'answered' ? 'The place answered · Romoa is deciding' : 'Waiting for the place to answer'}
                </T>
                <T size={14} color={C.muted}>
                  {d.status === 'decided'
                    ? d.refund_cents
                      ? `${money(d.refund_cents, d.currency)} is on its way back to you. It goes back the way you paid and can take a few days.`
                      : 'There is no refund this time.'
                    : 'Romoa holds the money for this booking until it is settled. We usually decide within 2 days.'}
                </T>
                {d.decision_note ? (
                  <T size={15} style={{ marginTop: 4 }}>
                    “{d.decision_note}”
                  </T>
                ) : null}
              </Card>
            </FadeIn>
            <FadeIn index={1}>
              <Card style={{ padding: 16, gap: 8 }}>
                <T size={13} weight="700" color={C.muted}>
                  YOU SAID · {REASON[d.reason].toUpperCase()}
                </T>
                <T size={15}>{d.guest_text}</T>
                {d.guest_photos.length ? (
                  <View style={styles.photos}>
                    {d.guest_photos.map((p) => (
                      <Image key={p} source={{ uri: mediaUrl(p) }} style={styles.photo} />
                    ))}
                  </View>
                ) : null}
              </Card>
            </FadeIn>
            {d.place_text ? (
              <FadeIn index={2}>
                <Card style={{ padding: 16, gap: 8 }}>
                  <T size={13} weight="700" color={C.muted}>
                    {b.business_name.toUpperCase()} SAID
                    {d.place_offer_cents ? ` · OFFERS ${money(d.place_offer_cents, d.currency)} BACK` : ''}
                  </T>
                  <T size={15}>{d.place_text}</T>
                  {d.place_photos.length ? (
                    <View style={styles.photos}>
                      {d.place_photos.map((p) => (
                        <Image key={p} source={{ uri: mediaUrl(p) }} style={styles.photo} />
                      ))}
                    </View>
                  ) : null}
                </Card>
              </FadeIn>
            ) : null}
            <Button title="Ask Romoa a question" kind="ghost" icon="help-buoy-outline" onPress={() => router.push('/help' as never)} />
          </>
        ) : !canOpen ? (
          <Card style={{ padding: 16 }}>
            <T size={15} color={C.muted}>
              You can report a problem on a paid booking, up to 14 days after your stay. For anything else, ask Romoa in Help.
            </T>
          </Card>
        ) : (
          <Card style={{ padding: 16, gap: 14 }}>
            <T size={16} weight="700">
              What went wrong?
            </T>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {(Object.keys(REASON) as DisputeReason[]).map((r) => (
                <Chip key={r} label={REASON[r]} on={reason === r} onPress={() => setReason(r)} />
              ))}
            </View>
            <TextInput
              value={text}
              onChangeText={(v) => setText(v.slice(0, 1000))}
              multiline
              placeholder="Tell us what happened. The place will see this."
              placeholderTextColor={C.faint}
              style={styles.input}
              accessibilityLabel="What happened"
            />
            <T size={14} weight="700">
              Photos help a lot
            </T>
            <PhotoPicker photos={photos} onChange={setPhotos} />
            <T size={14} weight="700">
              What would make it right?
            </T>
            <Segmented
              options={[
                { key: 'full', label: 'Full refund' },
                { key: 'part', label: 'Part of it back' },
              ]}
              value={ask}
              onChange={setAsk}
            />
            {ask === 'part' ? (
              <TextInput
                value={amount}
                onChangeText={setAmount}
                keyboardType="decimal-pad"
                placeholder={`Amount in ${b.currency}, up to ${(left / 100).toFixed(0)}`}
                placeholderTextColor={C.faint}
                style={[styles.input, { minHeight: 50 }]}
                accessibilityLabel="Amount you'd like back"
              />
            ) : null}
            <T size={12} color={C.muted}>
              Romoa holds the place's payment until this is settled. The place can answer, then a person at Romoa decides.
            </T>
            <Button title="Send to Romoa" icon="send" onPress={send} loading={busy} disabled={!ok} />
          </Card>
        )}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  input: { minHeight: 110, borderRadius: 14, borderWidth: 1.5, borderColor: C.line, backgroundColor: C.white, padding: 14, fontSize: 15, color: C.ink, textAlignVertical: 'top' },
  photos: { flexDirection: 'row', gap: 8 },
  photo: { width: 74, height: 74, borderRadius: 12, backgroundColor: C.soft },
});

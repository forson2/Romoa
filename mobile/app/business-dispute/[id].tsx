// A business answers a guest's problem report. Romoa holds the payout for this booking until it decides.
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Image, StyleSheet, TextInput, View } from 'react-native';

import { api, errorMessage, mediaUrl } from '../../src/api';
import { dialog } from '../../src/dialog';
import { PhotoPicker } from '../../src/disputePhotos';
import { REASON } from '../../src/disputes';
import { money } from '../../src/format';
import { Button, C, Card, ErrorState, FadeIn, H1, Loading, RoundButton, Screen, T, haptic, smooth } from '../../src/ui';
import { useAsync } from '../../src/useAsync';

export default function BusinessDispute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const data = useAsync(() => api.biz.dispute(id), [id]);
  const [text, setText] = useState('');
  const [offer, setOffer] = useState('');
  const [photos, setPhotos] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  if (data.loading) return <Loading />;
  const d = data.data;
  if (data.error || !d) return <ErrorState message={data.error?.message ?? 'There is no problem reported on this booking.'} onRetry={() => data.reload()} />;
  const offerCents = offer.trim() ? Math.round(Number(offer.replace(/[^0-9.]/g, '')) * 100) : null;
  const ok = text.trim().length >= 10 && (offerCents == null || offerCents <= d.total_cents);
  const canAnswer = d.status === 'open' || d.status === 'answered';

  const send = async () => {
    setBusy(true);
    try {
      await api.biz.answerDispute(id, { text: text.trim(), offer_cents: offerCents, photos });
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
          <H1>A guest reported a problem</H1>
          <T size={15} color={C.muted}>
            {REASON[d.reason]} · they paid {money(d.total_cents, d.currency)} · asked for{' '}
            {d.ask === 'full' || d.ask_cents == null ? 'a full refund' : `${money(d.ask_cents, d.currency)} back`}
          </T>
        </View>
        <FadeIn>
          <Card style={{ padding: 16, gap: 8 }}>
            <T size={13} weight="700" color={C.muted}>
              THE GUEST SAYS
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

        {d.status === 'decided' ? (
          <Card style={{ padding: 16, gap: 6 }}>
            <T size={15} weight="700" color={C.green}>
              Romoa decided
            </T>
            <T size={14} color={C.muted}>
              {d.refund_cents ? `The guest gets ${money(d.refund_cents, d.currency)} back.` : 'No refund: you are paid in full on the next payday.'}
            </T>
            {d.decision_note ? <T size={15}>“{d.decision_note}”</T> : null}
          </Card>
        ) : null}

        {d.place_text ? (
          <Card style={{ padding: 16, gap: 8 }}>
            <T size={13} weight="700" color={C.muted}>
              YOU ANSWERED{d.place_offer_cents ? ` · OFFERED ${money(d.place_offer_cents, d.currency)}` : ''}
            </T>
            <T size={15}>{d.place_text}</T>
          </Card>
        ) : null}

        {canAnswer ? (
          <Card style={{ padding: 16, gap: 14 }}>
            <T size={16} weight="700">
              {d.place_text ? 'Change your answer' : 'Tell Romoa your side'}
            </T>
            <TextInput
              value={text}
              onChangeText={(v) => setText(v.slice(0, 1000))}
              multiline
              placeholder="What happened, from your side. Be kind and clear: the guest sees it too."
              placeholderTextColor={C.faint}
              style={styles.input}
              accessibilityLabel="Your side"
            />
            <T size={14} weight="700">
              Photos (the room, a receipt, a message)
            </T>
            <PhotoPicker photos={photos} onChange={setPhotos} />
            <TextInput
              value={offer}
              onChangeText={setOffer}
              keyboardType="decimal-pad"
              placeholder={`Offer something back? Amount in ${d.currency} (optional)`}
              placeholderTextColor={C.faint}
              style={[styles.input, { minHeight: 50 }]}
              accessibilityLabel="Amount you offer back"
            />
            <T size={12} color={C.muted}>
              Romoa holds your payout for this booking until a person at Romoa decides, usually within 2 days.
            </T>
            <Button title="Send my answer" icon="send" onPress={send} loading={busy} disabled={!ok} />
          </Card>
        ) : null}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  input: { minHeight: 110, borderRadius: 14, borderWidth: 1.5, borderColor: C.line, backgroundColor: C.white, padding: 14, fontSize: 15, color: C.ink, textAlignVertical: 'top' },
  photos: { flexDirection: 'row', gap: 8 },
  photo: { width: 74, height: 74, borderRadius: 12, backgroundColor: C.soft },
});

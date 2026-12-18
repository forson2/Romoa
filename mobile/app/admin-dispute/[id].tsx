import { useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Image, StyleSheet, TextInput, View } from 'react-native';

import { AdminBack, AdminScreen, Avatar, Field, IconTile, Label, O, OButton, OCard, OSeg, Tag, dayLabel, when } from '../../src/admin';
import { api, errorMessage, mediaUrl } from '../../src/api';
import { cash } from '../../src/business';
import { dialog } from '../../src/dialog';
import { REASON } from '../../src/disputes';
import type { AdminDisputeDetail, DisputeOutcome } from '../../src/types';
import { ErrorState, FadeIn, PressableScale, Skeleton, T, haptic, smooth, useToast } from '../../src/ui';

const OUTCOMES: { key: DisputeOutcome; label: string }[] = [
  { key: 'guest', label: 'Guest is right' },
  { key: 'split', label: 'Meet in the middle' },
  { key: 'place', label: 'Place is right' },
  { key: 'custom', label: 'Choose an amount' },
];

export default function DisputeRoom() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const toast = useToast();
  const [d, setD] = useState<AdminDisputeDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<DisputeOutcome>('split');
  const [amount, setAmount] = useState('');
  const [payer, setPayer] = useState<'place' | 'romoa'>('place');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  // One booking: its own money (KES, TZS, …), not dollars.
  const cur = (c: number) => cash(c, d?.currency ?? 'USD');

  const load = useCallback(async () => {
    setError(null);
    try {
      const x = await api.admin.dispute(Number(id));
      smooth();
      setD(x);
    } catch (e) {
      setError(errorMessage(e));
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  if (error && !d) {
    return (
      <AdminScreen bottomSpace={40}>
        <AdminBack title="Dispute" />
        <ErrorState message={error} onRetry={load} />
      </AdminScreen>
    );
  }
  if (!d) {
    return (
      <AdminScreen bottomSpace={40}>
        <AdminBack title="Dispute" />
        <View style={{ padding: 20, gap: 14 }}>
          <Skeleton style={{ height: 120 }} />
          <Skeleton style={{ height: 220 }} />
        </View>
      </AdminScreen>
    );
  }

  const left = d.held_cents;
  const open = d.status === 'open' || d.status === 'answered';
  const typed = Math.round(Number(amount.replace(/[^0-9.]/g, '')) * 100) || 0;
  const refund = open ? { guest: left, split: Math.round(left / 2), place: 0, custom: Math.min(typed, left) }[outcome] : d.refund_cents;
  const romoaCan = refund <= d.fee_cents;
  const whoPays = open ? (romoaCan ? payer : 'place') : (d.payer ?? 'place');
  const fee = whoPays === 'place' ? Math.round(((left - refund) * d.fee_percent) / 100) : d.fee_cents - refund;
  const toPlace = whoPays === 'place' ? left - refund - fee : d.payout_cents;
  const parts = [
    { label: `Back to ${d.guest.split(' ')[0]}`, v: refund, c: O.red },
    { label: 'To the place', v: Math.max(0, toPlace), c: O.blue },
    { label: 'Romoa keeps', v: Math.max(0, fee), c: O.green },
  ];
  const total = Math.max(1, parts.reduce((n, p) => n + p.v, 0));
  const ready = note.trim().length >= 10 && (outcome !== 'custom' || typed > 0);

  const decide = () => {
    dialog(
      'Decide and release the money?',
      `${refund ? `${cur(refund)} goes back to ${d.guest.split(' ')[0]}` : 'No refund'}${refund && whoPays === 'romoa' ? ', paid by Romoa' : ''}. ` +
        'Both sides get your message by email, and the place is paid what is left on the next payday.',
      [
        { text: 'Not yet', style: 'cancel' },
        {
          text: 'Decide',
          onPress: async () => {
            setBusy(true);
            try {
              const x = await api.admin.decide(d.id, { outcome, refund_cents: refund, payer: whoPays, note: note.trim() });
              haptic.success();
              smooth();
              setD(x);
              toast('Decided. Both sides have been told.');
            } catch (e) {
              dialog("Couldn't decide", errorMessage(e));
            } finally {
              setBusy(false);
            }
          },
        },
      ],
      'scale',
    );
  };

  return (
    <AdminScreen bottomSpace={40}>
      <AdminBack
        title={`${d.guest.split(' ')[0]} vs ${d.place}`}
        sub={`${d.ref} · ${dayLabel(d.check_in)} – ${dayLabel(d.check_out)} · guest paid ${cur(d.total_cents)}`}
      />
      <View style={{ padding: 20, gap: 16 }}>
        <FadeIn>
          <OCard style={{ padding: 18, gap: 12 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Label>{open ? 'IF YOU DECIDE THIS WAY' : 'WHAT WAS DECIDED'}</Label>
              <T size={12} color={O.muted}>
                {open ? OUTCOMES.find((o) => o.key === outcome)?.label : OUTCOMES.find((o) => o.key === d.outcome)?.label}
              </T>
            </View>
            <View style={styles.split} accessibilityLabel={parts.map((p) => `${p.label} ${cur(p.v)}`).join(', ')}>
              {parts.map((p) =>
                p.v > 0 ? <View key={p.label} style={{ flex: p.v / total, backgroundColor: p.c }} /> : null,
              )}
            </View>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              {parts.map((p) => (
                <View key={p.label} style={{ gap: 2 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                    <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: p.c }} />
                    <T size={12} color={O.muted}>
                      {p.label}
                    </T>
                  </View>
                  <T size={22} weight="700" style={{ fontWeight: '800' }}>
                    {cur(p.v)}
                  </T>
                </View>
              ))}
            </View>
          </OCard>
        </FadeIn>

        <FadeIn index={1}>
          <Side
            who="Guest says"
            name={d.guest}
            note={d.guest_note}
            tag={d.ask === 'full' || d.ask_cents == null ? 'Asks: full refund' : `Asks: ${cur(d.ask_cents)} back`}
            reason={REASON[d.reason]}
            text={d.guest_text}
            photos={d.guest_photos}
            tone="blue"
          />
        </FadeIn>
        <FadeIn index={2}>
          {d.place_text ? (
            <Side
              who="Place says"
              name={d.place}
              note={d.place_note}
              tag={d.place_offer_cents ? `Offers: ${cur(d.place_offer_cents)} back` : 'Offers: no refund'}
              text={d.place_text}
              photos={d.place_photos}
              tone="amber"
            />
          ) : (
            <OCard style={{ padding: 18, flexDirection: 'row', gap: 12, alignItems: 'center' }}>
              <IconTile icon="hourglass-outline" tone="amber" />
              <T size={14} color={O.muted} style={{ flex: 1 }}>
                {d.place} hasn't answered yet. We emailed them; you can still decide.
              </T>
            </OCard>
          )}
        </FadeIn>

        <FadeIn index={3}>
          <OCard style={{ padding: 18, gap: 10 }}>
            <T size={16} weight="700">
              What the guest booked
            </T>
            <View style={styles.booked}>
              <IconTile icon="bed-outline" size={50} />
              <View style={{ flex: 1 }}>
                <T size={15} weight="700">
                  {d.room_name} · {cur(d.room_price_cents)} a night
                </T>
                <T size={12} color={O.muted}>
                  {d.ref} · {dayLabel(d.check_in)} to {dayLabel(d.check_out)}
                </T>
              </View>
            </View>
          </OCard>
        </FadeIn>

        {d.lines.length ? (
          <FadeIn index={4}>
            <OCard style={{ padding: 18, gap: 10 }}>
              <T size={16} weight="700">
                From their chat
              </T>
              {d.lines.map((m, i) => (
                <View key={i} style={[styles.bubble, m.from_guest ? styles.left : styles.right]}>
                  <T size={13}>
                    <T size={13} weight="700">
                      {m.who.split(' ')[0]}
                    </T>{' '}
                    · {m.body}
                  </T>
                </View>
              ))}
            </OCard>
          </FadeIn>
        ) : null}

        <FadeIn index={5}>
          <OCard style={{ padding: 18, gap: 2 }}>
            <T size={16} weight="700" style={{ marginBottom: 6 }}>
              What happened
            </T>
            {d.events.map((e, i) => (
              <View key={i} style={styles.event}>
                <View style={[styles.eventDot, { backgroundColor: /dispute|problem/i.test(e.text) ? O.red : O.blue }]} />
                <T size={13} style={{ flex: 1 }}>
                  {e.text}
                </T>
                <T size={12} color={O.muted}>
                  {when(e.at)}
                </T>
              </View>
            ))}
          </OCard>
        </FadeIn>

        {open ? (
          <FadeIn index={6}>
            <OCard style={{ padding: 18, gap: 14 }}>
              <T size={18} weight="700" style={{ fontWeight: '800' }}>
                Your decision
              </T>
              <Label>GIVE THE GUEST BACK</Label>
              {OUTCOMES.map((o) => {
                const on = o.key === outcome;
                const sub = {
                  guest: `Full refund · ${cur(left)} back`,
                  split: `Half back · ${cur(Math.round(left / 2))}`,
                  place: 'No refund · the place is paid on payday',
                  custom: 'Type any amount',
                }[o.key];
                return (
                  <PressableScale
                    key={o.key}
                    haptic="select"
                    onPress={() => setOutcome(o.key)}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: on }}
                    style={[styles.option, on ? styles.optionOn : null]}
                  >
                    <View style={[styles.radio, { borderColor: on ? O.blue : '#94A3B8' }]}>{on ? <View style={styles.radioIn} /> : null}</View>
                    <View style={{ flex: 1 }}>
                      <T size={15} weight="700">
                        {o.label}
                      </T>
                      <T size={13} color={O.muted}>
                        {sub}
                      </T>
                    </View>
                  </PressableScale>
                );
              })}
              {outcome === 'custom' ? (
                <View style={styles.amount}>
                  <T size={20} weight="700">
                    $
                  </T>
                  <TextInput
                    value={amount}
                    onChangeText={setAmount}
                    keyboardType="decimal-pad"
                    placeholder={`up to ${(left / 100).toFixed(0)}`}
                    placeholderTextColor={O.faint}
                    accessibilityLabel="Amount to give back"
                    style={{ flex: 1, fontSize: 20, fontWeight: '700', color: O.ink }}
                  />
                </View>
              ) : null}
              {refund > 0 ? (
                <View style={{ gap: 8 }}>
                  <Label>WHO PAYS THE REFUND</Label>
                  <OSeg
                    options={[
                      { key: 'place', label: 'The place' },
                      { key: 'romoa', label: romoaCan ? 'Romoa' : 'Romoa (too much)' },
                    ]}
                    value={whoPays}
                    onChange={(k) => (k === 'romoa' && !romoaCan ? dialog('Too much for Romoa', `Romoa can pay back at most its own fee on this booking (${cur(d.fee_cents)}).`) : setPayer(k))}
                  />
                </View>
              ) : null}
              <Field
                label="MESSAGE TO BOTH"
                value={note}
                onChangeText={setNote}
                multiline
                placeholder="Why you decided this way. Both sides get it by email."
                hint={note.trim().length < 10 ? 'Write at least a short sentence.' : undefined}
              />
              <OButton big label="Decide and release the money" icon="checkmark-circle" onPress={decide} disabled={!ready} busy={busy} />
            </OCard>
          </FadeIn>
        ) : (
          <FadeIn index={6}>
            <OCard style={{ padding: 18, gap: 6, backgroundColor: O.greenBg }}>
              <T size={16} weight="700" color={O.green}>
                Decided{d.decided_by ? ` by ${d.decided_by.split(' ')[0]}` : ''}
              </T>
              <T size={14} color="#14532D">
                {d.refund_cents ? `${cur(d.refund_cents)} back to the guest${d.payer === 'romoa' ? ', paid by Romoa' : ''}.` : 'No refund.'}{' '}
                {d.decision_note}
              </T>
            </OCard>
          </FadeIn>
        )}
      </View>
    </AdminScreen>
  );
}

function Side({
  who,
  name,
  note,
  tag,
  reason,
  text,
  photos,
  tone,
}: {
  who: string;
  name: string;
  note: string;
  tag: string;
  reason?: string;
  text: string;
  photos: string[];
  tone: 'blue' | 'amber';
}) {
  return (
    <OCard style={{ padding: 18, gap: 12 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Avatar name={name} size={42} tone={tone} />
        <View style={{ flex: 1 }}>
          <T size={15} weight="700">
            {who}
          </T>
          <T size={12} color={O.muted} lines={2}>
            {name} · {note}
          </T>
        </View>
      </View>
      <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
        {reason ? <Tag label={reason} tone="red" /> : null}
        <Tag label={tag} tone="grey" />
      </View>
      <T size={17} weight="600" style={{ lineHeight: 25 }}>
        “{text}”
      </T>
      {photos.length ? (
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {photos.map((p) => (
            <Image key={p} source={{ uri: mediaUrl(p) }} style={styles.photo} accessibilityLabel={`Photo from ${name}`} />
          ))}
        </View>
      ) : null}
    </OCard>
  );
}

const styles = StyleSheet.create({
  split: { flexDirection: 'row', height: 14, borderRadius: 7, overflow: 'hidden', gap: 2, backgroundColor: O.soft },
  booked: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 16, backgroundColor: O.fill },
  bubble: { maxWidth: '85%', padding: 10, borderRadius: 14 },
  left: { alignSelf: 'flex-start', backgroundColor: O.blueBg },
  right: { alignSelf: 'flex-end', backgroundColor: '#F6F0E6' },
  event: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 7 },
  eventDot: { width: 10, height: 10, borderRadius: 5 },
  option: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 16, backgroundColor: O.fill },
  optionOn: { backgroundColor: O.blueBg, borderWidth: 2, borderColor: O.blue, padding: 12 },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  radioIn: { width: 10, height: 10, borderRadius: 5, backgroundColor: O.blue },
  amount: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 54, paddingHorizontal: 16, borderRadius: 16, backgroundColor: O.fill },
  photo: { flex: 1, height: 110, borderRadius: 14, backgroundColor: O.soft },
});

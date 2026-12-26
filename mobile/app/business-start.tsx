import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { api, errorMessage } from '../src/api';
import { useAuth } from '../src/auth';
import { CityPicker } from '../src/cityPicker';
import { FontFamily } from '../src/fonts';
import { H as C } from '../src/host';
import { FootBar, HButton, HCard, HChip, HField, INK3, KeyboardPage, Line, RadioRow, goBack, hostPad, pickPhoto } from '../src/hostKit';
import { PAYOUT_WAYS, type PayoutMethod, payoutProblem, payoutWay } from '../src/payouts';
import type { BusinessKind, Listing } from '../src/types';
import { FadeIn, PressableScale, Screen, T, haptic, smooth, useToast } from '../src/ui';

const TYPES: [BusinessKind, string][] = [
  ['hotel', 'Hotel'],
  ['guesthouse', 'Guesthouse or B&B'],
  ['lodge', 'Resort or lodge'],
  ['villa', 'Villa or holiday home'],
  ['apartment', 'Apartment'],
];
// Services a stay can offer. They are booked with the stay, as extras, and start at a usual price.
const EXTRAS: [string, number][] = [
  ['Airport pickup', 2500],
  ['Breakfast', 800],
  ['Spa & massage', 4000],
  ['Tours & boat trips', 3500],
  ['Driver for the day', 6000],
  ['Private chef', 6000],
  ['Laundry', 1000],
];
const DOCS: ['reg' | 'id' | 'tax', string][] = [
  ['reg', 'Business registration'],
  ['id', 'Owner ID or passport'],
  ['tax', 'Tax number'],
];
const TITLES = ['What kind of stay is it?', 'What can guests add?', "Prove it's yours", 'Where should we pay you?'];
const SUBS = [
  'Romoa starts with places to stay. Pick the closest.',
  'Pick the extras you offer. They start at a usual price, and you change it any time.',
  'Only the Romoa team sees these. It takes 1–2 working days.',
  'Guests pay Romoa. Every Friday we pay you, minus 10%.',
];

export default function BusinessStart() {
  const toast = useToast();
  const { user, updateProfile } = useAuth();
  const [step, setStep] = useState(0);
  const [kind, setKind] = useState<BusinessKind>('hotel');
  const [name, setName] = useState(user?.business_name ?? '');
  const [city, setCity] = useState('');
  const [extras, setExtras] = useState<string[]>([]);
  const [listing, setListing] = useState<Listing | null>(null);
  const [docs, setDocs] = useState<string[]>([]);
  const [sending, setSending] = useState<string | null>(null);
  const [method, setMethod] = useState<PayoutMethod>('bank');
  const [account, setAccount] = useState('');
  const [busy, setBusy] = useState(false);

  const go = (n: number) => {
    haptic.select();
    smooth(260);
    setStep(n);
  };

  const next = async () => {
    if (step === 0) {
      if (name.trim().length < 2) return toast('Add the name of your stay', 'info');
      if (!city) return toast('Pick the city your stay is in', 'info');
      // The stay is saved after step 2, so its type, name and city can't be changed here after that.
      return go(1);
    }
    if (step === 2) return go(3);
    setBusy(true);
    try {
      if (step === 1) {
        if (!listing) {
          const picked = EXTRAS.filter(([n]) => extras.includes(n)).map(([n, cents]) => ({ name: n, price_cents: cents }));
          setListing(await api.biz.start({ kind, name: name.trim(), destination_slug: city, address: '', phone: user?.phone ?? '', about: '', extras: picked }));
          await updateProfile({}).catch(() => undefined); // you are now a business account
          haptic.success();
        }
        go(2);
      } else {
        if (account.trim()) {
          const problem = payoutProblem(method, account);
          if (problem) return toast(problem, 'info');
          await api.biz.setPayout(method, account.trim());
        }
        haptic.success();
        go(4);
      }
    } catch (e) {
      toast(errorMessage(e), 'error');
    } finally {
      setBusy(false);
    }
  };

  const addDoc = async (k: 'reg' | 'id' | 'tax') => {
    const p = await pickPhoto();
    if (p === 'denied') return toast('Allow photo access to add your papers', 'info');
    if (!p) return;
    setSending(k);
    try {
      await api.biz.uploadDocument(k, p.data, p.type);
      haptic.firm();
      smooth();
      setDocs((d) => [...new Set([...d, k])]);
    } catch (e) {
      toast(errorMessage(e), 'error');
    } finally {
      setSending(null);
    }
  };

  const first = listing ? 2 : 0;
  const way = payoutWay(method);

  return (
    <FontFamily.Provider value="dm">
      <KeyboardPage>
        <Screen background={C.page} bottomSpace={step < 4 ? 130 : 60}>
          <View style={hostPad}>
            {step < 4 ? (
              <>
                <FadeIn style={{ gap: 14 }}>
                  <View style={styles.between}>
                    <T size={13} weight="600" color={INK3}>
                      Step {step + 1} of 4
                    </T>
                    <PressableScale onPress={() => (listing ? router.replace('/business') : goBack('/business'))} accessibilityRole="link">
                      <T size={13.5} weight="600" color={C.primary}>
                        {listing ? 'Save and exit' : 'Exit'}
                      </T>
                    </PressableScale>
                  </View>
                  <View style={{ flexDirection: 'row', gap: 4 }}>
                    {TITLES.map((t, i) => (
                      <View key={t} style={[styles.bar, i <= step ? { backgroundColor: C.primary } : null]} />
                    ))}
                  </View>
                </FadeIn>
                <FadeIn key={`t${step}`} index={1} style={{ gap: 6 }}>
                  <T size={28} weight="700" style={{ letterSpacing: -0.8, lineHeight: 33 }}>
                    {TITLES[step]}
                  </T>
                  <T size={15} color={C.body} style={{ lineHeight: 22 }}>
                    {SUBS[step]}
                  </T>
                </FadeIn>
              </>
            ) : null}

            {step === 0 ? (
              <FadeIn index={2} style={{ gap: 22 }}>
                <View style={{ gap: 8 }} accessibilityRole="radiogroup">
                  {TYPES.map(([k, l]) => (
                    <RadioRow key={k} label={l} on={kind === k} onPress={() => setKind(k)} />
                  ))}
                </View>
                <HField label="Name of your stay" value={name} onChangeText={setName} placeholder="The name guests know you by" maxLength={120} />
                <View style={{ gap: 6 }}>
                  <T size={13} weight="600" color={C.body}>
                    City
                  </T>
                  <CityPicker value={city} onChange={setCity} />
                </View>
              </FadeIn>
            ) : step === 1 ? (
              <FadeIn index={2} style={styles.wrap}>
                {EXTRAS.map(([n]) => (
                  <HChip key={n} label={n} on={extras.includes(n)} onPress={() => setExtras((x) => (x.includes(n) ? x.filter((y) => y !== n) : [...x, n]))} />
                ))}
              </FadeIn>
            ) : step === 2 ? (
              <FadeIn index={2}>
                <HCard>
                  {DOCS.map(([k, l], i) => {
                    const on = docs.includes(k);
                    return (
                      <Line key={k} last={i === DOCS.length - 1} style={{ paddingVertical: 14 }}>
                        <View style={styles.tile}>
                          <Ionicons name="shield-outline" size={18} color={C.primary} />
                        </View>
                        <View style={{ flex: 1, gap: 2 }}>
                          <T size={15} weight="600">
                            {l}
                          </T>
                          <T size={12.5} color={on ? C.green : INK3}>
                            {sending === k ? 'Uploading…' : on ? 'Uploaded' : 'A clear photo'}
                          </T>
                        </View>
                        <PressableScale onPress={() => addDoc(k)} disabled={!!sending} accessibilityRole="button" accessibilityLabel={`${on ? 'Change' : 'Upload'} ${l}`} style={[styles.up, on ? { backgroundColor: C.white, borderColor: C.edge } : null]}>
                          <T size={13} weight="600" color={on ? C.ink : C.white}>
                            {on ? 'Change' : 'Upload'}
                          </T>
                        </PressableScale>
                      </Line>
                    );
                  })}
                </HCard>
              </FadeIn>
            ) : step === 3 ? (
              <FadeIn index={2} style={{ gap: 8 }}>
                {PAYOUT_WAYS.map((w) => (
                  <RadioRow
                    key={w.key}
                    label={w.label}
                    on={method === w.key}
                    onPress={() => {
                      setMethod(w.key);
                      setAccount('');
                    }}
                  />
                ))}
                <View style={{ height: 6 }} />
                <HField label={way.field} value={account} onChangeText={setAccount} placeholder={way.placeholder} keyboardType={way.keyboard} autoCapitalize={way.keyboard === 'email-address' ? 'none' : 'sentences'} />
                {way.note ? (
                  <T size={12.5} color={INK3} style={{ lineHeight: 18 }}>
                    {way.note}
                  </T>
                ) : null}
              </FadeIn>
            ) : (
              <FadeIn style={{ gap: 20, paddingTop: 40 }}>
                <View style={styles.tick}>
                  <Ionicons name="checkmark" size={28} color={C.green} />
                </View>
                <View style={{ gap: 6 }}>
                  <T size={28} weight="700" style={{ letterSpacing: -0.8, lineHeight: 33 }}>
                    Almost there
                  </T>
                  <T size={15} color={C.body} style={{ lineHeight: 22 }}>
                    {name.trim()} is saved. Add your rooms and photos, then send it for review. We check it in 1–2 working days, and you go live the moment you're verified.
                  </T>
                </View>
                <View style={{ gap: 10 }}>
                  <HButton title="Add my first room" onPress={() => router.replace({ pathname: '/business-tools/room', params: { listing: listing?.id ?? '' } } as never)} />
                  <HButton title="Go to Today" kind="plain" onPress={() => router.replace('/business')} />
                </View>
              </FadeIn>
            )}
          </View>
        </Screen>
        {step < 4 ? (
          <FootBar>
            {step > first ? <HButton title="Back" kind="plain" onPress={() => go(step - 1)} /> : null}
            <HButton title={step === 3 ? (account.trim() ? 'Finish' : 'Do this later') : 'Continue'} busy={busy} onPress={next} outer={{ flex: 1 }} />
          </FootBar>
        ) : null}
      </KeyboardPage>
    </FontFamily.Provider>
  );
}

const styles = StyleSheet.create({
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  bar: { flex: 1, height: 4, borderRadius: 2, backgroundColor: '#E6E3DD' },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tile: { width: 38, height: 38, borderRadius: 10, backgroundColor: C.soft, alignItems: 'center', justifyContent: 'center' },
  up: { height: 36, paddingHorizontal: 12, borderRadius: 10, borderWidth: 1, borderColor: C.primary, backgroundColor: C.primary, justifyContent: 'center' },
  tick: { width: 60, height: 60, borderRadius: 30, backgroundColor: C.greenSoft, alignItems: 'center', justifyContent: 'center' },
});

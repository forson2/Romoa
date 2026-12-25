import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import { useState } from 'react';
import { Image, KeyboardAvoidingView, Platform, StyleSheet, TextInput, View } from 'react-native';

import { CityPicker } from '../src/cityPicker';
import { api, errorMessage, mediaUrl } from '../src/api';
import { type Keyboard, PAYOUT_WAYS, type PayoutMethod, payoutProblem, payoutWay } from '../src/payouts';
import { useAuth } from '../src/auth';
import type { BusinessKind, Listing } from '../src/types';
import { BottomBar, Button, C, Card, FadeIn, H1, type IconName, PressableScale, RoundButton, Screen, T, haptic, smooth, useToast } from '../src/ui';

const TYPES: { key: BusinessKind; label: string; sub: string; icon: IconName }[] = [
  { key: 'hotel', label: 'Hotel', sub: 'Rooms with a front desk', icon: 'business-outline' },
  { key: 'guesthouse', label: 'Guesthouse or B&B', sub: 'A few rooms, often with breakfast', icon: 'home-outline' },
  { key: 'lodge', label: 'Resort or lodge', sub: 'Rooms or cottages with a pool, beach or park', icon: 'leaf-outline' },
  { key: 'villa', label: 'Villa or holiday home', sub: 'A whole house for one group', icon: 'sunny-outline' },
  { key: 'apartment', label: 'Apartment', sub: 'A flat with its own kitchen', icon: 'key-outline' },
];
// Services a stay can offer its guests. They are booked with the stay, as extras.
const EXTRAS: { name: string; icon: IconName; cents: number }[] = [
  { name: 'Airport pickup', icon: 'car-outline', cents: 2500 },
  { name: 'Breakfast', icon: 'cafe-outline', cents: 800 },
  { name: 'Spa & massage', icon: 'flower-outline', cents: 4000 },
  { name: 'Tours & trips', icon: 'compass-outline', cents: 3500 },
  { name: 'Private chef', icon: 'restaurant-outline', cents: 6000 },
  { name: 'Laundry', icon: 'shirt-outline', cents: 1000 },
];
const DOCS: { key: 'reg' | 'id' | 'tax'; label: string; sub: string }[] = [
  { key: 'reg', label: 'Business registration', sub: 'Business permit or certificate' },
  { key: 'id', label: 'Owner ID', sub: 'National ID or passport' },
  { key: 'tax', label: 'Tax number', sub: 'Your business tax or VAT number, as your country issues it' },
];
const STEPS = ['Type', 'Details', 'Verify', 'Payouts'];

async function pick(): Promise<{ data: string; type: 'image/jpeg' | 'image/png' | 'image/webp'; uri: string } | null> {
  const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!perm.granted) return null;
  const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.6, base64: true });
  const a = res.assets?.[0];
  if (res.canceled || !a?.base64) return null;
  const type = a.mimeType === 'image/png' ? 'image/png' : a.mimeType === 'image/webp' ? 'image/webp' : 'image/jpeg';
  return { data: a.base64, type, uri: a.uri };
}

export default function BusinessStart() {
  const toast = useToast();
  const { user, updateProfile } = useAuth();
  const [step, setStep] = useState(0);
  const [kind, setKind] = useState<BusinessKind>('hotel');
  const [name, setName] = useState(user?.business_name ?? '');
  const [city, setCity] = useState('');
  const [address, setAddress] = useState('');
  const [phone, setPhone] = useState(user?.phone ?? '');
  const [about, setAbout] = useState('');
  const [extras, setExtras] = useState<Record<string, string>>({});
  const [listing, setListing] = useState<Listing | null>(null);
  const [photos, setPhotos] = useState<string[]>([]);
  const [docs, setDocs] = useState<string[]>([]);
  const [method, setMethod] = useState<PayoutMethod>('bank');
  const [account, setAccount] = useState('');
  const [busy, setBusy] = useState(false);

  const go = (n: number) => {
    haptic.select();
    smooth(260);
    setStep(n);
  };

  const next = async () => {
    if (step === 0) return go(1);
    if (step === 1) {
      if (name.trim().length < 2) return toast('Add your business name', 'info');
      if (!city) return toast('Pick the city your business is in', 'info');
      if (listing) return go(2);
      setBusy(true);
      try {
        const picked = Object.keys(extras).map((n) => ({ name: n, price_cents: Math.max(0, Math.round((parseFloat(String(extras[n]).replace(',', '.')) || 0) * 100)) }));
        const l = await api.biz.start({ kind, name: name.trim(), destination_slug: city, address: address.trim(), phone: phone.trim(), about: about.trim(), extras: picked });
        setListing(l);
        await updateProfile({}).catch(() => undefined); // you are now a business account
        haptic.success();
        go(2);
      } catch (e) {
        toast(errorMessage(e), 'error');
      } finally {
        setBusy(false);
      }
      return;
    }
    if (step === 2) return go(3);
    if (step === 3) {
      setBusy(true);
      try {
        if (account.trim()) {
          const problem = payoutProblem(method, account);
          if (problem) {
            toast(problem, 'info');
            return;
          }
          await api.biz.setPayout(method, account.trim());
        }
        haptic.success();
        go(4);
      } catch (e) {
        toast(errorMessage(e), 'error');
      } finally {
        setBusy(false);
      }
    }
  };

  const addPhoto = async () => {
    if (!listing) return;
    const p = await pick();
    if (!p) return;
    try {
      const saved = await api.biz.uploadListingPhoto(listing.id, p.data, p.type);
      haptic.firm();
      smooth();
      setPhotos((x) => [...x, saved.url]);
    } catch (e) {
      toast(errorMessage(e), 'error');
    }
  };

  const addDoc = async (k: 'reg' | 'id' | 'tax') => {
    const p = await pick();
    if (!p) return;
    try {
      await api.biz.uploadDocument(k, p.data, p.type);
      haptic.firm();
      smooth();
      setDocs((d) => [...new Set([...d, k])]);
    } catch (e) {
      toast(errorMessage(e), 'error');
    }
  };

  const notes = ['You can list more stays later.', 'You can change these any time.', 'Your files are only seen by the Romoa team.', 'By sending, you agree to the Romoa business terms.'];

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: C.page }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Screen background={C.page} bottomSpace={140}>
        <View style={styles.pad}>
          <FadeIn style={{ gap: 14 }}>
            <RoundButton icon="chevron-back" label="Back" onPress={() => (step > 0 && step < 4 ? go(step - 1) : router.canGoBack() ? router.back() : router.replace('/business'))} />
            <H1>List your stay</H1>
            <T color={C.muted} style={{ marginTop: -10 }}>
              Free to list. Romoa checks every business before travellers can see it.
            </T>
          </FadeIn>

          {step < 4 ? (
            <View style={styles.steps}>
              {STEPS.map((s, i) => (
                <View key={s} style={{ flex: 1, gap: 6 }}>
                  <View style={[styles.bar, { backgroundColor: i <= step ? C.primary : C.line }]} />
                  <T size={12} weight="700" color={i <= step ? C.primary : C.faint}>
                    {s}
                  </T>
                </View>
              ))}
            </View>
          ) : null}

          {step === 0 ? (
            <FadeIn style={{ gap: 12 }}>
              <T size={19} weight="700">
                What kind of stay is it?
              </T>
              <View style={styles.grid}>
                {TYPES.map((t) => (
                  <PressableScale key={t.key} onPress={() => setKind(t.key)} style={[styles.type, kind === t.key && styles.typeOn]}>
                    <View style={[styles.typeIcon, { backgroundColor: kind === t.key ? C.primary : C.soft }]}>
                      <Ionicons name={t.icon} size={22} color={kind === t.key ? C.white : C.primary} />
                    </View>
                    <T weight="700">{t.label}</T>
                    <T size={12} color={C.muted}>
                      {t.sub}
                    </T>
                  </PressableScale>
                ))}
              </View>
            </FadeIn>
          ) : step === 1 ? (
            <FadeIn style={{ gap: 14 }}>
              <T size={19} weight="700">
                About your stay
              </T>
              <Field label="Name of your stay" value={name} onChange={setName} placeholder="The name guests know you by" />
              <View style={{ gap: 6 }}>
                <T size={13} weight="700">
                  City
                </T>
                <CityPicker value={city} onChange={setCity} />
                <T size={12} color={C.faint}>
                  Only cities that are open on Romoa. More open all the time.
                </T>
              </View>
              <Field label="Address" value={address} onChange={setAddress} placeholder="Street, area and city" />
              <Field label="Phone for bookings" value={phone} onChange={setPhone} placeholder="+XX XXX XXX XXX" keyboard="phone-pad" />
              <Field label="About" value={about} onChange={setAbout} placeholder="What makes your place special? At least 20 characters." multiline />
              <View style={{ gap: 8, marginTop: 4 }}>
                <T size={15} weight="700">
                  Extras you offer
                </T>
                <T size={12} color={C.faint}>
                  Guests add these when they book. Set a price per booking. You can change them later.
                </T>
                <View style={styles.extraGrid}>
                  {EXTRAS.map((x) => {
                    const on = x.name in extras;
                    return (
                      <PressableScale
                        key={x.name}
                        accessibilityRole="checkbox"
                        accessibilityState={{ checked: on }}
                        onPress={() => {
                          smooth(200);
                          setExtras((e) => {
                            const n = { ...e };
                            if (on) delete n[x.name];
                            else n[x.name] = String(x.cents / 100);
                            return n;
                          });
                        }}
                        style={[styles.extra, on && styles.extraOn]}
                      >
                        <Ionicons name={on ? 'checkmark' : x.icon} size={15} color={on ? C.white : C.muted} />
                        <T size={13} weight="600" color={on ? C.white : C.ink}>
                          {x.name}
                        </T>
                      </PressableScale>
                    );
                  })}
                </View>
                {Object.keys(extras).map((n) => (
                  <View key={n} style={styles.extraRow}>
                    <T size={14} style={{ flex: 1 }}>
                      {n}
                    </T>
                    <T size={14} color={C.faint}>
                      USD
                    </T>
                    <TextInput
                      value={extras[n]}
                      onChangeText={(v) => setExtras((e) => ({ ...e, [n]: v.replace(/[^0-9.,]/g, '') }))}
                      keyboardType="decimal-pad"
                      accessibilityLabel={`Price for ${n}`}
                      style={styles.extraPrice}
                      maxLength={8}
                    />
                  </View>
                ))}
              </View>
            </FadeIn>
          ) : step === 2 ? (
            <FadeIn style={{ gap: 14 }}>
              <View>
                <T size={19} weight="700">
                  Photos & verification
                </T>
                <T size={13} color={C.muted}>
                  Verified businesses get the ✓ badge travellers look for.
                </T>
              </View>
              <Card style={{ padding: 14, gap: 10 }}>
                <View style={styles.between}>
                  <T weight="700">Photos</T>
                  <T size={13} weight="700" color={photos.length >= 3 ? C.green : C.amberInk}>
                    {Math.min(photos.length, 3)}/3
                  </T>
                </View>
                <T size={12} color={C.muted}>
                  Real photos of your place. 3 are needed to go live.
                </T>
                <View style={styles.row}>
                  {[0, 1, 2].map((i) =>
                    photos[i] ? (
                      <Image key={i} source={{ uri: mediaUrl(photos[i]) }} style={styles.photo} />
                    ) : (
                      <PressableScale key={i} onPress={addPhoto} outerStyle={{ flex: 1 }} style={[styles.photo, styles.addPhoto, { flex: 0 }]} accessibilityRole="button" accessibilityLabel="Add a photo">
                        <T size={13} weight="700" color={C.muted}>
                          + Photo
                        </T>
                      </PressableScale>
                    ),
                  )}
                </View>
              </Card>
              {DOCS.map((d) => {
                const on = docs.includes(d.key);
                return (
                  <Card key={d.key} style={[styles.doc, on && { borderColor: '#BBF7D0' }]}>
                    <View style={[styles.docMark, { backgroundColor: on ? C.greenSoft : C.bg }]}>
                      <T size={18} weight="700" color={on ? C.green : C.muted}>
                        {on ? '✓' : '+'}
                      </T>
                    </View>
                    <View style={{ flex: 1 }}>
                      <T weight="700">{d.label}</T>
                      <T size={12} color={C.muted}>
                        {d.sub}
                      </T>
                    </View>
                    <PressableScale onPress={() => addDoc(d.key)} style={[styles.upload, on && styles.uploadOn]}>
                      <T size={13} weight="700" color={on ? C.green : C.white}>
                        {on ? 'Added' : 'Upload'}
                      </T>
                    </PressableScale>
                  </Card>
                );
              })}
            </FadeIn>
          ) : step === 3 ? (
            <FadeIn style={{ gap: 12 }}>
              <View>
                <T size={19} weight="700">
                  How you get paid
                </T>
                <T size={13} color={C.muted}>
                  Travellers pay through Romoa's licensed payment partner. We send your money here.
                </T>
              </View>
              {PAYOUT_WAYS.map((w) => (
                <PressableScale
                  key={w.key}
                  onPress={() => {
                    setMethod(w.key);
                    setAccount('');
                  }}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: method === w.key }}
                  style={[styles.pay, method === w.key && styles.typeOn]}
                >
                  <View style={[styles.radio, method === w.key && styles.radioOn]} />
                  <View style={{ flex: 1 }}>
                    <T weight="700">{w.label}</T>
                    <T size={12} color={C.muted}>
                      {w.sub}
                    </T>
                  </View>
                </PressableScale>
              ))}
              <Field label={payoutWay(method).field} value={account} onChange={setAccount} placeholder={payoutWay(method).placeholder} keyboard={payoutWay(method).keyboard} />
              {payoutWay(method).note ? (
                <T size={12} color={C.muted}>
                  {payoutWay(method).note}
                </T>
              ) : null}
              <View style={styles.fees}>
                {[
                  ['Listing on Romoa', 'Free'],
                  ['Fee per booking', '10% (example)'],
                  ['Payout', 'After the guest checks in'],
                ].map(([a, b]) => (
                  <View key={a} style={styles.between}>
                    <T size={13} color="#1E3A8A">
                      {a}
                    </T>
                    <T size={13} weight="700" color="#1E3A8A">
                      {b}
                    </T>
                  </View>
                ))}
              </View>
            </FadeIn>
          ) : (
            <FadeIn style={{ gap: 14 }}>
              <Card style={{ padding: 22, alignItems: 'center', gap: 10 }}>
                <View style={styles.clock}>
                  <Ionicons name="time-outline" size={30} color={C.amberInk} />
                </View>
                <T size={20} weight="700" style={{ textAlign: 'center' }}>
                  {name.trim() || 'Your business'} is set up
                </T>
                <T color={C.muted} style={{ textAlign: 'center' }}>
                  Finish your listing (rooms or what to book, and prices), then send it for review. You can do it now or later.
                </T>
              </Card>
              <Card style={{ padding: 16, gap: 12 }}>
                <T weight="700">What happens next</T>
                {[
                  ['✓', 'Account created', true],
                  ['2', 'Finish your listing and send it for review', false],
                  ['3', 'Romoa checks your documents and listing', false],
                  ['4', 'You get the ✓ Verified badge and go live', false],
                ].map(([n, label, done]) => (
                  <View key={String(label)} style={styles.row}>
                    <View style={[styles.num, { backgroundColor: done ? C.greenSoft : C.bg }]}>
                      <T size={12} weight="700" color={done ? C.green : C.muted}>
                        {n}
                      </T>
                    </View>
                    <T size={14} color={done ? C.ink : C.body} style={{ flex: 1 }}>
                      {label}
                    </T>
                  </View>
                ))}
              </Card>
              <Button title="Finish my listing" onPress={() => router.replace('/business/listings')} />
              <Button title="Go to my dashboard" kind="ghost" onPress={() => router.replace('/business')} />
            </FadeIn>
          )}
        </View>
      </Screen>
      {step < 4 ? (
        <BottomBar>
          <T size={12} color={C.muted} style={{ flex: 1 }}>
            {notes[step]}
          </T>
          <Button title={step === 3 ? 'Finish' : 'Continue'} loading={busy} onPress={next} style={{ height: 52, paddingHorizontal: 24 }} />
        </BottomBar>
      ) : null}
    </KeyboardAvoidingView>
  );
}

function Field({
  label,
  value,
  onChange,
  placeholder,
  keyboard,
  multiline,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  keyboard?: Keyboard;
  multiline?: boolean;
}) {
  return (
    <View style={{ gap: 6 }}>
      <T size={13} weight="700">
        {label}
      </T>
      <TextInput
        value={value}
        onChangeText={onChange}
        placeholder={placeholder}
        placeholderTextColor={C.slate}
        keyboardType={keyboard ?? 'default'}
        autoCapitalize={keyboard === 'email-address' ? 'none' : 'sentences'}
        accessibilityLabel={label}
        multiline={multiline}
        style={[styles.field, multiline && { height: 96, paddingTop: 12, textAlignVertical: 'top' }]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  extraGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  extra: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 38, paddingHorizontal: 12, borderRadius: 19, borderWidth: 1.5, borderColor: C.edge, backgroundColor: C.white },
  extraOn: { backgroundColor: C.ink, borderColor: C.ink },
  extraRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: C.line },
  extraPrice: { width: 84, height: 40, borderRadius: 10, borderWidth: 1.5, borderColor: C.edge, paddingHorizontal: 10, fontSize: 15, textAlign: 'right', color: C.ink, backgroundColor: C.white },
  pad: { paddingHorizontal: 20, gap: 20 },
  steps: { flexDirection: 'row', gap: 6 },
  bar: { height: 6, borderRadius: 3 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  type: { width: '48%', flexGrow: 1, minHeight: 112, padding: 14, borderRadius: 20, borderWidth: 2, borderColor: C.line, backgroundColor: C.white, gap: 6 },
  typeOn: { borderColor: C.primary, backgroundColor: '#F8FBFF' },
  typeIcon: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  between: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  field: { height: 50, borderRadius: 14, borderWidth: 1.5, borderColor: C.edge, backgroundColor: C.white, paddingHorizontal: 14, fontSize: 15, color: C.ink },
  photo: { flex: 1, height: 92, borderRadius: 14 },
  addPhoto: { borderWidth: 1.5, borderStyle: 'dashed', borderColor: C.slate, alignItems: 'center', justifyContent: 'center', backgroundColor: C.bg },
  doc: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14 },
  docMark: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  upload: { height: 38, paddingHorizontal: 14, borderRadius: 12, backgroundColor: C.primary, justifyContent: 'center' },
  uploadOn: { backgroundColor: C.white, borderWidth: 1.5, borderColor: '#BBF7D0' },
  pay: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 20, borderWidth: 2, borderColor: C.line, backgroundColor: C.white },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: C.edge },
  radioOn: { borderColor: C.primary, backgroundColor: C.primary },
  fees: { padding: 14, borderRadius: 18, backgroundColor: C.soft, gap: 6 },
  clock: { width: 64, height: 64, borderRadius: 32, backgroundColor: C.amberSoft, alignItems: 'center', justifyContent: 'center' },
  num: { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
});

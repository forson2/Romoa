import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import { useState } from 'react';
import { Image, KeyboardAvoidingView, Platform, StyleSheet, TextInput, View } from 'react-native';

import { api, errorMessage, mediaUrl } from '../src/api';
import { type Keyboard, PAYOUT_WAYS, type PayoutMethod, payoutProblem, payoutWay } from '../src/payouts';
import { useAuth } from '../src/auth';
import type { BusinessKind, Listing } from '../src/types';
import { BottomBar, Button, C, Card, Chip, FadeIn, H1, type IconName, PressableScale, RoundButton, Screen, T, haptic, smooth, useToast } from '../src/ui';

const TYPES: { key: BusinessKind; label: string; sub: string; icon: IconName; tint: string; ink: string }[] = [
  { key: 'hotel', label: 'Stay', sub: 'Hotel, guesthouse, villa or apartment', icon: 'bed-outline', tint: '#EFF6FF', ink: '#1D4ED8' },
  { key: 'spa', label: 'Massage & spa', sub: 'Massage, spa and wellness', icon: 'flower-outline', tint: '#F3E8FF', ink: '#6D28D9' },
  { key: 'photographer', label: 'Photographer', sub: 'Photo shoots at the best spots', icon: 'camera-outline', tint: '#FEF3C7', ink: '#D97706' },
  { key: 'driver', label: 'Driver', sub: 'Airport pickups and day hire', icon: 'car-outline', tint: '#DCFCE7', ink: '#15803D' },
  { key: 'guide', label: 'Guide & trips', sub: 'Tours, boat trips, experiences', icon: 'compass-outline', tint: '#CFFAFE', ink: '#0E7490' },
  { key: 'chef', label: 'Chef', sub: "Cooks at the traveller's stay", icon: 'restaurant-outline', tint: '#FEE2E2', ink: '#B91C1C' },
];
const CITIES = [
  { slug: 'mombasa', label: 'Mombasa' },
  { slug: 'zanzibar', label: 'Zanzibar' },
];
const DOCS: { key: 'reg' | 'id' | 'tax'; label: string; sub: string }[] = [
  { key: 'reg', label: 'Business registration', sub: 'Business permit or certificate' },
  { key: 'id', label: 'Owner ID', sub: 'National ID or passport' },
  { key: 'tax', label: 'Tax PIN', sub: 'KRA PIN in Kenya · TIN in Tanzania' },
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
  const [city, setCity] = useState('mombasa');
  const [address, setAddress] = useState('');
  const [phone, setPhone] = useState(user?.phone ?? '');
  const [about, setAbout] = useState('');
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
      if (listing) return go(2);
      setBusy(true);
      try {
        const l = await api.biz.start({ kind, name: name.trim(), destination_slug: city, address: address.trim(), phone: phone.trim(), about: about.trim() });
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

  const notes = ['You can add more types later.', 'You can change these any time.', 'Your files are only seen by the Romoa team.', 'By sending, you agree to the Romoa business terms.'];

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: C.page }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Screen background={C.page} bottomSpace={140}>
        <View style={styles.pad}>
          <FadeIn style={{ gap: 14 }}>
            <RoundButton icon="chevron-back" label="Back" onPress={() => (step > 0 && step < 4 ? go(step - 1) : router.canGoBack() ? router.back() : router.replace('/business'))} />
            <H1>List your business</H1>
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
                What do you offer?
              </T>
              <View style={styles.grid}>
                {TYPES.map((t) => (
                  <PressableScale key={t.key} onPress={() => setKind(t.key)} style={[styles.type, kind === t.key && styles.typeOn]}>
                    <View style={[styles.typeIcon, { backgroundColor: t.tint }]}>
                      <Ionicons name={t.icon} size={22} color={t.ink} />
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
                About your business
              </T>
              <Field label="Business name" value={name} onChange={setName} placeholder="e.g. Nyali Shore Hotel" />
              <View style={{ gap: 6 }}>
                <T size={13} weight="700">
                  City
                </T>
                <View style={styles.row}>
                  {CITIES.map((c) => (
                    <Chip key={c.slug} label={c.label} on={city === c.slug} tone="blue" onPress={() => setCity(c.slug)} />
                  ))}
                </View>
                <T size={12} color={C.faint}>
                  Only places travellers can visit in Romoa. More cities soon.
                </T>
              </View>
              <Field label="Address" value={address} onChange={setAddress} placeholder="e.g. Links Road, Nyali" />
              <Field label="Phone for bookings" value={phone} onChange={setPhone} placeholder="+XX XXX XXX XXX" keyboard="phone-pad" />
              <Field label="About" value={about} onChange={setAbout} placeholder="What makes your place special? At least 20 characters." multiline />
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

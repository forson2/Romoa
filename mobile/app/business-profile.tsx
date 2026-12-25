import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Image, ScrollView, StyleSheet, Switch, TextInput, View } from 'react-native';
import MapView, { Marker } from 'react-native-maps';

import { api, errorMessage, mediaUrl } from '../src/api';
import { useAuth } from '../src/auth';
import { NEED_LABEL } from '../src/business';
import { dialog } from '../src/dialog';
import { gradientFor } from '../src/kit';
import { AMENITIES, LANGUAGES, PlaceInfo, RULES } from '../src/placeinfo';
import { langName } from '../src/translate';
import type { Amenity, HoursSlot, Listing, RuleKey, StayDetail } from '../src/types';
import { BottomBar, Button, C, Card, Chip, FadeIn, H1, PressableScale, RoundButton, Screen, Segmented, Skeleton, T, haptic, smooth, useToast } from '../src/ui';

interface Draft {
  name: string;
  tagline: string;
  about: string;
  address: string;
  directions: string;
  phone: string;
  whatsapp: boolean;
  amenities: Amenity[];
  languages: string[];
  open_24h: boolean;
  hours: HoursSlot[];
  rules: Partial<Record<RuleKey, boolean>>;
  lat: number;
  lng: number;
}

const DEFAULT_HOURS: HoursSlot[] = [
  { days: 'Mon – Fri', opens: '07:00', closes: '22:00' },
  { days: 'Saturday', opens: '07:00', closes: '23:00' },
  { days: 'Sunday', opens: '08:00', closes: '21:00' },
];
const OPENS = ['06:00', '07:00', '08:00', '09:00'];
const CLOSES = ['18:00', '20:00', '22:00', '23:00'];

const fromStay = (d: StayDetail): Draft => ({
  name: d.name,
  tagline: d.tagline ?? '',
  about: d.about,
  address: d.address,
  directions: d.directions ?? '',
  phone: d.phone ?? '',
  whatsapp: !!d.whatsapp,
  amenities: d.amenities ?? [],
  languages: d.languages?.length ? d.languages : ['en'],
  open_24h: d.open_24h !== false,
  hours: d.hours?.length ? d.hours.map((h) => ({ ...h, opens: h.opens.slice(0, 5), closes: h.closes.slice(0, 5) })) : DEFAULT_HOURS,
  rules: d.rules ?? {},
  lat: d.lat ?? -4.0435,
  lng: d.lng ?? 39.6682,
});

export default function BusinessProfile() {
  const toast = useToast();
  const { user, signOut } = useAuth();
  const [listings, setListings] = useState<Listing[] | null>(null);
  const [sel, setSel] = useState<string | null>(null);
  const [stay, setStay] = useState<StayDetail | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [saved, setSaved] = useState<Draft | null>(null);
  const [mode, setMode] = useState<'edit' | 'preview'>('edit');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api.biz
      .listings()
      .then((l) => {
        setListings(l);
        setSel(l[0]?.id ?? null);
      })
      .catch((e) => toast(errorMessage(e), 'error'));
  }, [toast]);

  const load = useCallback(
    async (id: string) => {
      try {
        const d = await api.biz.listing(id);
        smooth();
        setStay(d);
        setDraft(fromStay(d));
        setSaved(fromStay(d));
      } catch (e) {
        toast(errorMessage(e), 'error');
      }
    },
    [toast],
  );
  useEffect(() => {
    if (sel) {
      setStay(null);
      load(sel);
    }
  }, [sel, load]);

  const put = (patch: Partial<Draft>) => setDraft((d: Draft | null) => (d ? { ...d, ...patch } : d));
  const dirty = !!draft && !!saved && JSON.stringify(draft) !== JSON.stringify(saved);
  const d = draft;

  // How complete the profile is, and the next thing worth adding.
  const checks: [boolean, string][] = d
    ? [
        [(stay?.photos.length ?? 0) >= 3, 'Add 3 photos in Listings'],
        [!!stay?.logo_url, 'Add your logo'],
        [d.tagline.trim().length > 5, 'Add a tagline'],
        [d.about.trim().length >= 80, 'Write a bit more about you'],
        [d.amenities.length >= 3, 'Pick 3 highlights'],
        [d.languages.length >= 1, 'Add a language'],
        [d.address.trim().length > 3, 'Add your address'],
        [d.phone.trim().length > 6, 'Add a phone number'],
      ]
    : [];
  const pct = checks.length ? Math.round((checks.filter((c) => c[0]).length / checks.length) * 100) : 0;
  const next = checks.find((c) => !c[0])?.[1] ?? 'Looking great';

  const save = async () => {
    if (!stay || !d) return;
    setSaving(true);
    try {
      const out = await api.biz.updateListing(stay.id, {
        name: d.name.trim(),
        tagline: d.tagline.trim(),
        about: d.about.trim(),
        address: d.address.trim(),
        directions: d.directions.trim(),
        phone: d.phone.trim(),
        whatsapp: d.whatsapp,
        amenities: d.amenities,
        languages: d.languages,
        open_24h: d.open_24h,
        hours: d.hours,
        rules: d.rules,
        lat: d.lat,
        lng: d.lng,
      });
      haptic.success();
      setStay(out);
      setDraft(fromStay(out));
      setSaved(fromStay(out));
      toast('Saved · travellers see the new version now');
    } catch (e) {
      toast(errorMessage(e), 'error');
    } finally {
      setSaving(false);
    }
  };

  const changeLogo = async () => {
    if (!stay) return;
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) return toast('Allow photo access to add a logo', 'info');
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.7, base64: true, allowsEditing: true, aspect: [1, 1] });
    const a = res.assets?.[0];
    if (res.canceled || !a?.base64) return;
    try {
      const type = a.mimeType === 'image/png' ? 'image/png' : a.mimeType === 'image/webp' ? 'image/webp' : 'image/jpeg';
      const out = await api.biz.uploadLogo(stay.id, a.base64, type);
      haptic.firm();
      smooth();
      setStay(out);
    } catch (e) {
      toast(errorMessage(e), 'error');
    }
  };

  const account = () =>
    dialog(
      'Log out?',
      'Your listings, bookings and messages stay saved. Log back in any time.',
      [
        { text: 'Stay', style: 'cancel' },
        { text: 'Log out', style: 'destructive', onPress: () => signOut() },
      ],
      'log-out-outline',
    );

  const initials = (d?.name ?? '')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w: string) => w[0])
    .join('')
    .toUpperCase();
  const cover = stay?.photos[0]?.url;
  const toggle = <K extends 'amenities' | 'languages'>(key: K, v: Draft[K][number]) => {
    if (!d) return;
    const list = d[key] as string[];
    put({ [key]: list.includes(v as string) ? list.filter((x) => x !== v) : [...list, v] } as Partial<Draft>);
  };

  return (
    <View style={{ flex: 1, backgroundColor: C.page }}>
      <Screen background={C.page} bottomSpace={mode === 'edit' ? 130 : 40}>
        <View style={styles.pad}>
          <FadeIn style={styles.head}>
            <RoundButton icon="chevron-back" label="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/business'))} />
            <View style={{ flex: 1 }}>
              <H1>Business profile</H1>
              <T size={13} color={C.muted}>
                What travellers see about you
              </T>
            </View>
          </FadeIn>

          {listings && listings.length > 1 ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.bleed} contentContainerStyle={{ paddingHorizontal: 20, gap: 8 }}>
              {listings.map((l) => (
                <Chip key={l.id} label={l.name} on={l.id === sel} tone="blue" onPress={() => setSel(l.id)} />
              ))}
            </ScrollView>
          ) : null}

          <Segmented<'edit' | 'preview'>
            value={mode}
            onChange={(m) => {
              smooth();
              setMode(m);
            }}
            options={[
              { key: 'edit', label: 'Edit' },
              { key: 'preview', label: 'How travellers see you' },
            ]}
          />

          {listings && listings.length === 0 ? (
            <Card style={{ padding: 18, gap: 10 }}>
              <T weight="700">No business yet</T>
              <T color={C.muted}>Set up your business first; then you can shape how travellers see it.</T>
              <Button title="Set up my business" onPress={() => router.push('/business-start')} />
            </Card>
          ) : !stay || !d ? (
            <View style={{ gap: 12 }}>
              <Skeleton style={{ height: 90 }} />
              <Skeleton style={{ height: 220 }} />
            </View>
          ) : mode === 'preview' ? (
            <FadeIn style={{ gap: 12 }}>
              <View style={styles.previewTag}>
                <T size={12} weight="700" color="#92400E">
                  Preview · {dirty ? 'with your unsaved changes' : 'this is what travellers see'}
                </T>
              </View>
              <Card style={{ overflow: 'hidden' }}>
                {cover ? (
                  <Image source={{ uri: mediaUrl(cover) }} style={styles.cover} />
                ) : (
                  <LinearGradient colors={gradientFor(d.name)} style={styles.cover} />
                )}
                <View style={{ padding: 16, gap: 12 }}>
                  <View style={styles.logoRow}>
                    {stay.logo_url ? (
                      <Image source={{ uri: mediaUrl(stay.logo_url) }} style={styles.logoSmall} />
                    ) : (
                      <View style={[styles.logoSmall, { backgroundColor: C.primary }]}>
                        <T size={18} weight="700" color={C.white}>
                          {initials}
                        </T>
                      </View>
                    )}
                    <T size={13} weight="700">
                      {stay.rating ? `★ ${stay.rating.toFixed(1)} (${stay.review_count})` : 'New on Romoa'}
                      {stay.status === 'verified' ? '  ·  ✓ Verified' : ''}
                    </T>
                  </View>
                  <View>
                    <T size={21} weight="700">
                      {d.name}
                    </T>
                    {d.tagline ? (
                      <T size={14} color={C.muted}>
                        {d.tagline}
                      </T>
                    ) : null}
                  </View>
                  <PlaceInfo s={{ ...stay, ...d }} />
                  {stay.needs_supported.length ? (
                    <T size={13} weight="600" color="#1E3A8A">
                      {stay.needs_supported.map((n) => `✓ ${NEED_LABEL[n]}`).join(' · ')}
                    </T>
                  ) : null}
                  {d.about ? (
                    <T size={14} color="#334155" style={{ lineHeight: 21 }}>
                      {d.about}
                    </T>
                  ) : null}
                  <T size={12} color={C.faint} style={{ textAlign: 'center' }}>
                    Phone{d.whatsapp ? ' and WhatsApp' : ''} shown after booking
                  </T>
                </View>
              </Card>
              <Button title="Edit something" kind="ghost" onPress={() => setMode('edit')} />
            </FadeIn>
          ) : (
            <FadeIn style={{ gap: 14 }}>
              <Card style={{ padding: 14, gap: 8 }}>
                <View style={styles.between}>
                  <T weight="700">Profile {pct}% complete</T>
                  <T size={12} weight="700" color={pct === 100 ? C.green : C.primary}>
                    {next}
                  </T>
                </View>
                <View style={styles.track}>
                  <View style={[styles.fill, { width: `${pct}%`, backgroundColor: pct === 100 ? C.green : C.primary }]} />
                </View>
              </Card>

              <Card style={{ overflow: 'hidden' }}>
                {cover ? (
                  <Image source={{ uri: mediaUrl(cover) }} style={styles.coverEdit} />
                ) : (
                  <LinearGradient colors={gradientFor(d.name)} style={styles.coverEdit} />
                )}
                <PressableScale onPress={() => router.push('/business/listings')} style={styles.coverBtn}>
                  <T size={12} weight="700" color={C.white}>
                    Photos ›
                  </T>
                </PressableScale>
                <View style={styles.logoEditRow}>
                  <PressableScale onPress={changeLogo} accessibilityLabel="Change logo">
                    {stay.logo_url ? (
                      <Image source={{ uri: mediaUrl(stay.logo_url) }} style={styles.logo} />
                    ) : (
                      <View style={[styles.logo, { backgroundColor: C.primary }]}>
                        <T size={22} weight="700" color={C.white}>
                          {initials}
                        </T>
                      </View>
                    )}
                    <View style={styles.plus}>
                      <Ionicons name="camera" size={12} color={C.white} />
                    </View>
                  </PressableScale>
                  <T size={12} color={C.muted} style={{ paddingBottom: 6 }}>
                    Tap your logo to change it. The cover is your first listing photo.
                  </T>
                </View>
              </Card>

              <Card style={styles.section}>
                <T size={16} weight="700">
                  About you
                </T>
                <Field label="Business name" value={d.name} onChange={(v) => put({ name: v })} max={120} />
                <Field label="Tagline" hint={`${80 - d.tagline.length} left`} value={d.tagline} onChange={(v) => put({ tagline: v })} max={80} placeholder="One line travellers remember" />
                <Field label="About" hint={`${d.about.length}/4000`} value={d.about} onChange={(v) => put({ about: v })} max={4000} multiline placeholder="What makes your place special?" />
              </Card>

              <Card style={styles.section}>
                <View>
                  <T size={16} weight="700">
                    What you offer
                  </T>
                  <T size={12} color={C.muted}>
                    Shown as highlights at the top of your page
                  </T>
                </View>
                <View style={styles.wrap}>
                  {AMENITIES.map((a) => {
                    const on = d.amenities.includes(a.key);
                    return <Chip key={a.key} small label={`${on ? '✓ ' : ''}${a.label}`} on={on} tone="blue" onPress={() => toggle('amenities', a.key)} />;
                  })}
                </View>
              </Card>

              <Card style={styles.section}>
                <T size={16} weight="700">
                  Languages you speak
                </T>
                <View style={styles.wrap}>
                  {LANGUAGES.map((l) => {
                    const on = d.languages.includes(l);
                    return <Chip key={l} small label={`${on ? '✓ ' : ''}${langName(l)}`} on={on} tone="blue" onPress={() => toggle('languages', l)} />;
                  })}
                </View>
              </Card>

              <Card style={styles.section}>
                <T size={16} weight="700">
                  Where you are
                </T>
                <View style={styles.map}>
                  <MapView
                    style={StyleSheet.absoluteFill}
                    region={{ latitude: d.lat, longitude: d.lng, latitudeDelta: 0.01, longitudeDelta: 0.01 }}
                    onPress={(e: { nativeEvent: { coordinate: { latitude: number; longitude: number } } }) =>
                      put({ lat: e.nativeEvent.coordinate.latitude, lng: e.nativeEvent.coordinate.longitude })
                    }
                  >
                    <Marker
                      coordinate={{ latitude: d.lat, longitude: d.lng }}
                      draggable
                      onDragEnd={(e: { nativeEvent: { coordinate: { latitude: number; longitude: number } } }) =>
                        put({ lat: e.nativeEvent.coordinate.latitude, lng: e.nativeEvent.coordinate.longitude })
                      }
                    />
                  </MapView>
                </View>
                <T size={12} color={C.faint}>
                  Drag the pin or tap the map to put it exactly on your entrance.
                </T>
                <Field label="Address" value={d.address} onChange={(v) => put({ address: v })} max={300} />
                <Field label="How to find you" value={d.directions} onChange={(v) => put({ directions: v })} max={200} placeholder="e.g. Next to Nyali Centre, blue gate" />
              </Card>

              <Card style={styles.section}>
                <View style={styles.between}>
                  <T size={16} weight="700">
                    {stay.kind === 'hotel' || stay.kind === 'guesthouse' || stay.kind === 'lodge' || stay.kind === 'villa' || stay.kind === 'apartment' ? 'Reception hours' : 'Opening hours'}
                  </T>
                  <View style={styles.row}>
                    <T size={13} weight="600">
                      Open 24 h
                    </T>
                    <Switch value={d.open_24h} onValueChange={(v: boolean) => put({ open_24h: v })} trackColor={{ true: C.green, false: C.edge }} thumbColor={C.white} />
                  </View>
                </View>
                {!d.open_24h
                  ? d.hours.map((h, i) => (
                      <View key={h.days} style={{ gap: 6 }}>
                        <T size={13} weight="700">
                          {h.days}
                        </T>
                        <View style={styles.wrap}>
                          {OPENS.map((o) => (
                            <Chip key={`o${o}`} small label={`from ${o}`} on={h.opens === o} onPress={() => put({ hours: d.hours.map((x, j) => (j === i ? { ...x, opens: o } : x)) })} />
                          ))}
                          {CLOSES.map((c) => (
                            <Chip key={`c${c}`} small label={`to ${c}`} on={h.closes === c} onPress={() => put({ hours: d.hours.map((x, j) => (j === i ? { ...x, closes: c } : x)) })} />
                          ))}
                        </View>
                      </View>
                    ))
                  : null}
              </Card>

              <Card style={styles.section}>
                <T size={16} weight="700">
                  Contact
                </T>
                <Field label="Phone" value={d.phone} onChange={(v) => put({ phone: v })} max={30} keyboard="phone-pad" placeholder="+254 7XX XXX XXX" />
                <View style={styles.between}>
                  <T weight="600">Same number on WhatsApp</T>
                  <Switch value={d.whatsapp} onValueChange={(v: boolean) => put({ whatsapp: v })} trackColor={{ true: C.green, false: C.edge }} thumbColor={C.white} />
                </View>
                <View style={styles.note}>
                  <Ionicons name="lock-closed-outline" size={16} color={C.primary} />
                  <T size={12} color="#1E3A8A" style={{ flex: 1, lineHeight: 17 }}>
                    Guests see your phone and WhatsApp only after they book. Before that they message you in Romoa, so every booking and payment stays protected.
                  </T>
                </View>
              </Card>

              <Card style={styles.section}>
                <T size={16} weight="700">
                  House rules
                </T>
                {RULES.map((r) => (
                  <View key={r.key} style={styles.between}>
                    <T weight="600">{r.label}</T>
                    <View style={styles.seg}>
                      {[false, true].map((v) => {
                        const on = (d.rules[r.key] ?? false) === v;
                        return (
                          <PressableScale key={String(v)} onPress={() => put({ rules: { ...d.rules, [r.key]: v } })} style={[styles.segBtn, on && styles.segOn]}>
                            <T size={12} weight="700" color={on ? C.primary : C.muted}>
                              {v ? 'Allowed' : 'No'}
                            </T>
                          </PressableScale>
                        );
                      })}
                    </View>
                  </View>
                ))}
                <PressableScale onPress={() => router.push('/business/listings')}>
                  <T size={13} weight="700" color={C.primary}>
                    Check-in times, prices and rooms are in Listings ›
                  </T>
                </PressableScale>
              </Card>

              <Card style={styles.section}>
                <T size={16} weight="700">
                  Your account
                </T>
                <T size={13} color={C.muted}>
                  {user?.full_name} · {user?.email}
                </T>
                <View style={styles.row}>
                  <View style={{ flex: 1 }}>
                    <Button title="Edit my details" kind="ghost" onPress={() => router.push('/edit-profile')} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Button title="Log out" kind="ghost" onPress={account} />
                  </View>
                </View>
              </Card>
            </FadeIn>
          )}
        </View>
      </Screen>
      {mode === 'edit' && d ? (
        <BottomBar>
          <View style={{ flexShrink: 1 }}>
            <T weight="700">{dirty ? 'You have changes' : 'All up to date'}</T>
            <T size={12} color={C.muted}>
              {dirty ? 'Travellers see them after you save' : 'Change anything above'}
            </T>
          </View>
          <Button title={dirty ? 'Save' : '✓ Saved'} loading={saving} disabled={!dirty} onPress={save} style={{ height: 50, paddingHorizontal: 24 }} />
        </BottomBar>
      ) : null}
    </View>
  );
}

function Field({
  label,
  hint,
  value,
  onChange,
  max,
  multiline,
  placeholder,
  keyboard,
}: {
  label: string;
  hint?: string;
  value: string;
  onChange: (v: string) => void;
  max: number;
  multiline?: boolean;
  placeholder?: string;
  keyboard?: 'phone-pad' | 'default';
}) {
  return (
    <View style={{ gap: 6 }}>
      <View style={styles.between}>
        <T size={13} weight="700">
          {label}
        </T>
        {hint ? (
          <T size={12} color={C.faint}>
            {hint}
          </T>
        ) : null}
      </View>
      <TextInput
        value={value}
        onChangeText={onChange}
        maxLength={max}
        multiline={multiline}
        placeholder={placeholder}
        placeholderTextColor={C.slate}
        keyboardType={keyboard ?? 'default'}
        style={[styles.field, multiline && { height: 110, paddingTop: 12, textAlignVertical: 'top' }]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  pad: { paddingHorizontal: 20, gap: 16 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  bleed: { marginHorizontal: -20 },
  between: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  track: { height: 8, borderRadius: 4, backgroundColor: C.bg, overflow: 'hidden' },
  fill: { height: 8, borderRadius: 4 },
  section: { padding: 16, gap: 12 },
  coverEdit: { height: 140, width: '100%' },
  coverBtn: { position: 'absolute', right: 10, top: 100, height: 30, paddingHorizontal: 12, borderRadius: 15, backgroundColor: 'rgba(15,23,42,0.62)', justifyContent: 'center' },
  logoEditRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 12, paddingHorizontal: 14, paddingBottom: 14, marginTop: -34 },
  logo: { width: 76, height: 76, borderRadius: 22, borderWidth: 4, borderColor: C.white, alignItems: 'center', justifyContent: 'center' },
  plus: { position: 'absolute', right: -4, bottom: -4, width: 26, height: 26, borderRadius: 13, backgroundColor: C.primary, borderWidth: 2, borderColor: C.white, alignItems: 'center', justifyContent: 'center' },
  field: { height: 48, borderRadius: 14, borderWidth: 1.5, borderColor: C.edge, backgroundColor: C.white, paddingHorizontal: 14, fontSize: 15, color: C.ink },
  map: { height: 160, borderRadius: 16, overflow: 'hidden', backgroundColor: C.bg },
  note: { flexDirection: 'row', gap: 10, padding: 12, borderRadius: 14, backgroundColor: C.soft },
  seg: { flexDirection: 'row', gap: 4, padding: 3, borderRadius: 12, backgroundColor: C.bg },
  segBtn: { height: 30, paddingHorizontal: 12, borderRadius: 9, justifyContent: 'center' },
  segOn: { backgroundColor: C.white },
  previewTag: { alignSelf: 'center', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 14, backgroundColor: '#FEF3C7' },
  cover: { height: 180, width: '100%' },
  logoRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 12, marginTop: -44 },
  logoSmall: { width: 64, height: 64, borderRadius: 18, borderWidth: 4, borderColor: C.white, alignItems: 'center', justifyContent: 'center' },
});

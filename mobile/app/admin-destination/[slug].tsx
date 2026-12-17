// Make or edit a destination in 5 steps: basics, photos, details, top spots, then who can see it.
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Switch, TextInput, View } from 'react-native';

import { AdminBack, AdminScreen, Field, Label, O, OButton, OCard, OSeg, Pill, Tag, dayLabel } from '../../src/admin';
import { api, errorMessage, mediaUrl } from '../../src/api';
import { dialog } from '../../src/dialog';
import { INTEREST } from '../../src/kit';
import type { AdminDestDetail, AdminDestIn, DestStatus, GoodFor, Interest } from '../../src/types';
import { ErrorState, FadeIn, PressableScale, Scene, Skeleton, T, haptic, smooth, useToast } from '../../src/ui';

const STEPS = ['Basics', 'Photos', 'Details', 'Top spots', 'Publish'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const GOOD: Record<GoodFor, string> = {
  families: 'Families',
  couples: 'Couples',
  solo_women: 'Solo women',
  friends: 'Friends',
  older: 'Older travellers',
  stepfree: 'Step-free',
};
const KINDS = ['Beaches', 'Nature', 'Culture', 'Food', 'Adventure'];
const MIN_PHOTOS = 5;

const EMPTY: AdminDestIn = {
  name: '',
  country: '',
  region: '',
  opens_on: null,
  tagline: '',
  summary: '',
  interests: [],
  good_for: [],
  months: [],
  lat: null,
  lng: null,
  weather: '',
  plugs: '',
  currency: '',
  per_usd: null,
  pay_with: '',
  language: '',
  hello: '',
  getting_there: '',
  entry: '',
  safety: 'normal',
  prices: [],
  emergency: [
    { label: 'Police', number: '' },
    { label: 'Ambulance', number: '' },
  ],
  spots: [],
};

const pick = (d: AdminDestDetail): AdminDestIn => ({
  name: d.name,
  country: d.country,
  region: d.region,
  opens_on: d.opens_on,
  tagline: d.tagline,
  summary: d.summary,
  interests: d.interests,
  good_for: d.good_for,
  months: d.months,
  lat: d.lat,
  lng: d.lng,
  weather: d.weather,
  plugs: d.plugs,
  currency: d.currency,
  per_usd: d.per_usd,
  pay_with: d.pay_with,
  language: d.language,
  hello: d.hello,
  getting_there: d.getting_there,
  entry: d.entry,
  safety: d.safety,
  prices: d.prices,
  emergency: d.emergency,
  spots: d.spots,
});

const toggle = <K,>(list: K[], k: K, max?: number) => (list.includes(k) ? list.filter((x) => x !== k) : max && list.length >= max ? list : [...list, k]);
const num = (s: string) => {
  const n = Number(s.replace(/,/g, '').trim());
  return s.trim() && Number.isFinite(n) ? n : null;
};

export default function DestinationEditor() {
  const params = useLocalSearchParams<{ slug: string }>();
  const toast = useToast();
  const [slug, setSlug] = useState<string | null>(params.slug === 'new' ? null : params.slug);
  const [d, setD] = useState<AdminDestDetail | null>(null);
  const [f, setF] = useState<AdminDestIn>(EMPTY);
  const [step, setStep] = useState(1);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [dirty, setDirty] = useState(false);
  const scroll = useRef<ScrollView>(null);

  const load = useCallback(async () => {
    if (!slug) return;
    setError(null);
    try {
      const x = await api.admin.destination(slug);
      setD(x);
      setF(pick(x));
    } catch (e) {
      setError(errorMessage(e));
    }
  }, [slug]);
  useEffect(() => {
    load();
    // Only the first time: later saves set the state themselves.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const set = (patch: Partial<AdminDestIn>) => {
    setF((x) => ({ ...x, ...patch }));
    setDirty(true);
  };

  /** Save what is typed. A new destination is created the first time. */
  const save = async (): Promise<AdminDestDetail | null> => {
    if (f.name.trim().length < 2 || f.country.trim().length < 2) {
      dialog('Name and country first', 'Give the destination a name and a country before going on.');
      return null;
    }
    setBusy(true);
    try {
      const body = { ...f, emergency: f.emergency.filter((e) => e.label.trim()) };
      const x = slug ? await api.admin.saveDestination(slug, body) : await api.admin.createDestination(body);
      setSlug(x.slug);
      setD(x);
      setF(pick(x));
      setDirty(false);
      return x;
    } catch (e) {
      dialog("Couldn't save", errorMessage(e));
      return null;
    } finally {
      setBusy(false);
    }
  };

  const goTo = async (n: number) => {
    if (n === step) return;
    if (dirty || !slug) {
      const ok = await save();
      if (!ok) return;
    }
    smooth();
    setStep(n);
    scroll.current?.scrollTo({ y: 0, animated: true });
  };

  if (slug && !d) {
    return (
      <AdminScreen bottomSpace={40}>
        <AdminBack title="Destination" />
        {error ? <ErrorState message={error} onRetry={load} /> : <Skeleton style={{ height: 300, margin: 20 }} />}
      </AdminScreen>
    );
  }

  const checks = d?.checks ?? [];
  const doneStep = (n: number) => checks.length > 0 && checks.filter((c) => c.step === n && !c.optional).every((c) => c.done);

  return (
    <View style={{ flex: 1, backgroundColor: O.bg }}>
      <ScrollView ref={scroll} style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: 60 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <AdminBack
          title={d ? d.name : 'New destination'}
          sub={d ? `${d.country} · ${d.status === 'live' ? 'Live' : d.status === 'soon' ? 'Coming soon' : 'Draft'}` : 'Add a place travellers can look forward to'}
          right={busy ? <Tag label="Saving…" tone="grey" /> : d ? <Tag label={dirty ? 'Not saved' : 'Saved'} tone={dirty ? 'amber' : 'green'} /> : undefined}
        />
        <View style={{ padding: 20, gap: 18 }}>
          <View style={{ gap: 10 }}>
            <T size={14} weight="700">
              Step {step} of 5 · {STEPS[step - 1]}
            </T>
            <View style={{ flexDirection: 'row', gap: 6 }} accessibilityRole="tablist">
              {STEPS.map((s, i) => {
                const here = step === i + 1;
                return (
                  <Pressable
                    key={s}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: here }}
                    accessibilityLabel={s}
                    onPress={() => goTo(i + 1)}
                    style={{ flex: 1, gap: 6 }}
                  >
                    <View style={{ height: 6, borderRadius: 3, backgroundColor: here ? O.blue : doneStep(i + 1) ? '#86B3F9' : '#DCE6F5' }} />
                    <T size={11} weight={here ? '700' : '600'} color={here ? O.blue : O.muted} lines={1}>
                      {s}
                    </T>
                  </Pressable>
                );
              })}
            </View>
          </View>

          {step === 1 ? <Basics f={f} set={set} /> : null}
          {step === 2 && d ? <Photos d={d} onChange={setD} /> : null}
          {step === 3 ? <Details f={f} set={set} /> : null}
          {step === 4 ? <Spots f={f} set={set} hasPin={f.lat != null} /> : null}
          {step === 5 && d ? <Publish d={d} f={f} onChange={(x) => { setD(x); setF(pick(x)); }} goTo={goTo} toast={toast} /> : null}

          {step < 5 ? (
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <OButton flex={1} tone="white" label={step === 1 ? 'Save draft' : 'Back'} busy={busy && step === 1} onPress={() => (step === 1 ? save().then((x) => x && toast('Draft saved')) : goTo(step - 1))} />
              <OButton flex={1.6} big label={`Next: ${STEPS[step]}`} busy={busy} onPress={() => goTo(step + 1)} />
            </View>
          ) : (
            <OButton tone="white" label="Back" onPress={() => goTo(4)} />
          )}
          {d && d.status === 'draft' ? (
            <Pressable
              accessibilityRole="button"
              onPress={() =>
                dialog(`Delete the draft ${d.name}?`, 'Its photos and details are removed. This can’t be undone.', [
                  { text: 'Keep it', style: 'cancel' },
                  {
                    text: 'Delete',
                    style: 'destructive',
                    onPress: async () => {
                      try {
                        await api.admin.deleteDestination(d.slug);
                        router.back();
                      } catch (e) {
                        dialog("Couldn't delete", errorMessage(e));
                      }
                    },
                  },
                ])
              }
              style={{ alignSelf: 'center', padding: 10 }}
            >
              <T size={13} weight="700" color={O.red}>
                Delete this draft
              </T>
            </Pressable>
          ) : null}
        </View>
      </ScrollView>
    </View>
  );
}

function Section({ title, sub }: { title: string; sub?: string }) {
  return (
    <View style={{ gap: 3 }}>
      <T size={18} weight="700" style={{ fontWeight: '800', letterSpacing: -0.3 }}>
        {title}
      </T>
      {sub ? (
        <T size={13} color={O.muted}>
          {sub}
        </T>
      ) : null}
    </View>
  );
}

// ---------- 1. basics ----------
function Basics({ f, set }: { f: AdminDestIn; set: (p: Partial<AdminDestIn>) => void }) {
  const [pin, setPin] = useState(f.lat != null ? `${f.lat}, ${f.lng}` : '');
  const [opens, setOpens] = useState(f.opens_on ?? '');
  const readPin = (s: string) => {
    setPin(s);
    const m = s.match(/(-?\d+(?:\.\d+)?)\s*[, ]\s*(-?\d+(?:\.\d+)?)/);
    if (!s.trim()) set({ lat: null, lng: null });
    else if (m && Math.abs(Number(m[1])) <= 90 && Math.abs(Number(m[2])) <= 180) set({ lat: Number(m[1]), lng: Number(m[2]) });
  };
  const readOpens = (s: string) => {
    setOpens(s);
    if (!s.trim()) set({ opens_on: null });
    else if (/^\d{4}-\d{2}-\d{2}$/.test(s.trim()) && !Number.isNaN(Date.parse(s.trim()))) set({ opens_on: s.trim() });
  };
  return (
    <OCard style={{ padding: 18, gap: 16 }}>
      <Section title="The basics" sub="What travellers see first in Explore and search." />
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Field style={{ flex: 1 }} label="DESTINATION NAME" value={f.name} onChangeText={(v) => set({ name: v })} placeholder="e.g. Diani Beach" />
        <Field style={{ flex: 1 }} label="COUNTRY" value={f.country} onChangeText={(v) => set({ country: v })} placeholder="e.g. Kenya" />
      </View>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Field style={{ flex: 1 }} label="AREA OR REGION" value={f.region} onChangeText={(v) => set({ region: v })} placeholder="e.g. South Coast" />
        <Field
          style={{ flex: 1 }}
          label="OPENS FOR TRIPS"
          value={opens}
          onChangeText={readOpens}
          placeholder="2027-02-01"
          hint={f.opens_on ? dayLabel(f.opens_on) : opens ? 'Year-month-day' : 'Optional'}
          autoCapitalize="none"
        />
      </View>
      <Field
        label="ONE LINE FOR TRAVELLERS"
        value={f.tagline}
        onChangeText={(v) => set({ tagline: v.slice(0, 80) })}
        multiline
        placeholder="The feeling of the place in one sentence"
        hint={`${f.tagline.length} / 80${f.tagline.length < 20 ? ' · at least 20' : ''}`}
      />
      <Field
        label="ABOUT THIS DESTINATION"
        value={f.summary}
        onChangeText={(v) => set({ summary: v.slice(0, 1200) })}
        multiline
        placeholder="What it is like, who will love it, what makes it different"
        hint={`${f.summary.length} / 1200${f.summary.length < 80 ? ' · at least 80' : ''}`}
      />
      <Label>MOODS · PICK UP TO 4</Label>
      <View style={styles.wrap}>
        {(Object.keys(INTEREST) as Interest[]).map((k) => (
          <Pill key={k} label={INTEREST[k].label} on={f.interests.includes(k)} onPress={() => set({ interests: toggle(f.interests, k, 4) })} />
        ))}
      </View>
      <Label>GOOD FOR</Label>
      <View style={styles.wrap}>
        {(Object.keys(GOOD) as GoodFor[]).map((k) => (
          <Pill key={k} label={GOOD[k]} on={f.good_for.includes(k)} onPress={() => set({ good_for: toggle(f.good_for, k) })} />
        ))}
      </View>
      <Field
        label="PLACE ON THE MAP"
        value={pin}
        onChangeText={readPin}
        placeholder="-4.3167, 39.5833"
        keyboardType="numbers-and-punctuation"
        hint={
          f.lat != null
            ? `✓ Pinned at ${f.lat.toFixed(4)}, ${f.lng?.toFixed(4)}`
            : 'In Google Maps, press and hold the place, then copy the two numbers at the top.'
        }
      />
    </OCard>
  );
}

// ---------- 2. photos ----------
function Photos({ d, onChange }: { d: AdminDestDetail; onChange: (x: AdminDestDetail) => void }) {
  const toast = useToast();
  const [sel, setSel] = useState(0);
  const [cap, setCap] = useState('');
  const [by, setBy] = useState('');
  const [busy, setBusy] = useState(false);
  const p = d.photos[Math.min(sel, d.photos.length - 1)];

  useEffect(() => {
    setCap(p?.caption ?? '');
    setBy(p?.credit ?? '');
  }, [p?.id, p?.caption, p?.credit]);

  const run = async (fn: () => Promise<AdminDestDetail>, after?: (x: AdminDestDetail) => void) => {
    setBusy(true);
    try {
      const x = await fn();
      smooth();
      onChange(x);
      after?.(x);
    } catch (e) {
      dialog("Couldn't change the photos", errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const add = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) return toast('Allow photo access to add photos', 'info');
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.7, base64: true, allowsEditing: true, aspect: [4, 3] });
    const a = res.assets?.[0];
    if (res.canceled || !a?.base64) return;
    const type = a.mimeType === 'image/png' ? 'image/png' : a.mimeType === 'image/webp' ? 'image/webp' : 'image/jpeg';
    await run(
      () => api.admin.addDestPhoto(d.slug, a.base64 as string, type),
      (x) => {
        haptic.firm();
        setSel(x.photos.length - 1);
      },
    );
  };

  const move = (by: number) => {
    const ids = d.photos.map((x) => x.id);
    const j = sel + by;
    if (j < 0 || j >= ids.length) return;
    [ids[sel], ids[j]] = [ids[j], ids[sel]];
    run(() => api.admin.orderDestPhotos(d.slug, ids), () => setSel(j));
  };

  const cover = () => {
    if (!p || sel === 0) return;
    const ids = [p.id, ...d.photos.filter((x) => x.id !== p.id).map((x) => x.id)];
    run(() => api.admin.orderDestPhotos(d.slug, ids), () => setSel(0));
  };

  return (
    <OCard style={{ padding: 18, gap: 14 }}>
      <Section title="Photos" sub={`At least ${MIN_PHOTOS}. Real, bright, wide shots of the place. No logos, no text on photos.`} />
      <Scene uri={d.photos[0] ? mediaUrl(d.photos[0].url) : null} seed={d.slug} style={{ height: 200, borderRadius: 18 }}>
        <View style={{ position: 'absolute', left: 12, top: 12 }}>
          <Tag label="Cover photo" tone="blue" />
        </View>
        {d.photos[0]?.caption ? (
          <View style={styles.capBar}>
            <T size={13} weight="600" color={O.white}>
              {d.photos[0].caption}
            </T>
          </View>
        ) : null}
      </Scene>
      <View style={styles.grid}>
        {d.photos.map((x, i) => (
          <Pressable
            key={x.id}
            onPress={() => setSel(i)}
            accessibilityRole="button"
            accessibilityState={{ selected: i === sel }}
            accessibilityLabel={`Photo ${i + 1}${x.caption ? `: ${x.caption}` : ''}`}
            style={[styles.thumb, i === sel ? { borderColor: O.blue } : null]}
          >
            <Image source={{ uri: mediaUrl(x.url) }} style={StyleSheet.absoluteFill} />
            <View style={styles.num}>
              <T size={11} weight="700">
                {i === 0 ? 'Cover' : i + 1}
              </T>
            </View>
          </Pressable>
        ))}
        {d.photos.length < 12 ? (
          <PressableScale onPress={add} disabled={busy} accessibilityRole="button" accessibilityLabel="Add a photo" outerStyle={styles.addOuter} style={styles.add}>
            <Ionicons name="add" size={24} color={O.blue} />
            <T size={12} weight="700" color={O.blue}>
              {busy ? 'Adding…' : 'Add photo'}
            </T>
          </PressableScale>
        ) : null}
      </View>
      <T size={13} weight="600" color={d.photos.length < MIN_PHOTOS ? O.amber : O.green}>
        {d.photos.length} of 12 photos{d.photos.length < MIN_PHOTOS ? ` · add ${MIN_PHOTOS - d.photos.length} more` : ' · looks good'}
      </T>
      {p ? (
        <View style={styles.well}>
          <T size={14} weight="700">
            Photo {sel + 1}
            {sel === 0 ? ' · cover' : ''}
          </T>
          <Field label="CAPTION · WHERE IS THIS?" value={cap} onChangeText={setCap} placeholder="e.g. Morning on the south end of the beach" />
          <Field label="PHOTO BY" value={by} onChangeText={setBy} placeholder="Name of the photographer" />
          {cap !== p.caption || by !== p.credit ? (
            <OButton tone="soft" label="Save caption" busy={busy} onPress={() => run(() => api.admin.editDestPhoto(d.slug, p.id, cap.trim(), by.trim()), () => toast('Caption saved'))} />
          ) : null}
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <OButton flex={2} tone={sel === 0 ? 'greenSoft' : 'blue'} label={sel === 0 ? 'This is the cover' : 'Make cover'} onPress={cover} busy={busy} />
            <OButton flex={1} tone="white" label="←" onPress={() => move(-1)} disabled={sel === 0 || busy} />
            <OButton flex={1} tone="white" label="→" onPress={() => move(1)} disabled={sel >= d.photos.length - 1 || busy} />
          </View>
          <OButton
            tone="redSoft"
            label="Remove photo"
            busy={busy}
            onPress={() =>
              dialog('Remove this photo?', undefined, [
                { text: 'Keep', style: 'cancel' },
                { text: 'Remove', style: 'destructive', onPress: () => run(() => api.admin.deleteDestPhoto(d.slug, p.id), () => setSel(Math.max(0, sel - 1))) },
              ])
            }
          />
        </View>
      ) : null}
    </OCard>
  );
}

// ---------- 3. details ----------
function Details({ f, set }: { f: AdminDestIn; set: (p: Partial<AdminDestIn>) => void }) {
  const [item, setItem] = useState('');
  const [low, setLow] = useState('');
  const [high, setHigh] = useState('');
  const [rate, setRate] = useState(f.per_usd != null ? String(f.per_usd) : '');
  const rows = f.prices.flatMap((g, gi) => g.rows.map((r, ri) => ({ ...r, gi, ri, group: g.title })));

  const addPrice = () => {
    const lo = num(low);
    if (!item.trim() || lo == null) return;
    const hi = num(high) ?? lo;
    const groups = f.prices.length ? f.prices.map((g) => ({ ...g, rows: [...g.rows] })) : [{ icon: '🛒', title: 'Everyday prices', rows: [] }];
    groups[0].rows.push({ item: item.trim(), note: '', low: Math.min(lo, hi), high: Math.max(lo, hi) });
    set({ prices: groups });
    setItem('');
    setLow('');
    setHigh('');
  };
  const removePrice = (gi: number, ri: number) =>
    set({ prices: f.prices.map((g, i) => (i === gi ? { ...g, rows: g.rows.filter((_, j) => j !== ri) } : g)).filter((g) => g.rows.length) });

  return (
    <OCard style={{ padding: 18, gap: 16 }}>
      <Section title="Know before you go" sub="Shown as Key facts and in Local tips." />
      <Label>BEST MONTHS TO GO</Label>
      <View style={styles.months}>
        {MONTHS.map((m, i) => {
          const on = f.months.includes(i + 1);
          return (
            <PressableScale
              key={m}
              haptic="select"
              onPress={() => set({ months: toggle(f.months, i + 1).sort((a, b) => a - b) })}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: on }}
              accessibilityLabel={m}
              outerStyle={{ width: '15%', flexGrow: 1 }}
              style={[styles.month, { backgroundColor: on ? O.greenBg : O.fill }]}
            >
              <T size={12} weight="700" color={on ? O.green : O.muted}>
                {m}
              </T>
            </PressableScale>
          );
        })}
      </View>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Field style={{ flex: 1 }} label="WEATHER" value={f.weather} onChangeText={(v) => set({ weather: v })} placeholder="27–31°, dry" />
        <Field style={{ flex: 1 }} label="PLUGS" value={f.plugs} onChangeText={(v) => set({ plugs: v })} placeholder="Type G" />
      </View>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Field style={{ flex: 1 }} label="MONEY" value={f.currency} onChangeText={(v) => set({ currency: v.toUpperCase().slice(0, 3) })} placeholder="KES" autoCapitalize="characters" />
        <Field
          style={{ flex: 1 }}
          label="1 USD ="
          value={rate}
          onChangeText={(v) => {
            setRate(v);
            set({ per_usd: num(v) });
          }}
          placeholder="129"
          keyboardType="decimal-pad"
        />
        <Field style={{ flex: 1.2 }} label="PAY WITH" value={f.pay_with} onChangeText={(v) => set({ pay_with: v })} placeholder="Card, cash, mobile money" />
      </View>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Field style={{ flex: 1 }} label="LANGUAGE" value={f.language} onChangeText={(v) => set({ language: v })} placeholder="Swahili, English" />
        <Field style={{ flex: 1 }} label="SAY HELLO" value={f.hello} onChangeText={(v) => set({ hello: v })} placeholder="Jambo" />
      </View>
      <Field label="GETTING THERE" value={f.getting_there} onChangeText={(v) => set({ getting_there: v.slice(0, 200) })} multiline placeholder="Nearest airport and how long it takes" />
      <Field label="VISA AND ENTRY" value={f.entry} onChangeText={(v) => set({ entry: v.slice(0, 200) })} multiline placeholder="What most travellers need to enter" />
      <Label>SAFETY RIGHT NOW</Label>
      <OSeg
        options={[
          { key: 'normal', label: 'All normal' },
          { key: 'care', label: 'Take care' },
          { key: 'avoid', label: 'Not safe now' },
        ]}
        value={f.safety}
        onChange={(v) => set({ safety: v })}
      />
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <Label>LOCAL PRICES{f.currency ? ` · IN ${f.currency}` : ''}</Label>
        <T size={12} color={O.muted}>
          at least 3
        </T>
      </View>
      <View style={[styles.well, { paddingVertical: 4 }]}>
        {rows.length === 0 ? (
          <T size={13} color={O.muted} style={{ paddingVertical: 10 }}>
            No prices yet.
          </T>
        ) : (
          rows.map((r, i) => (
            <View key={`${r.gi}-${r.ri}`} style={[styles.priceRow, i ? styles.line : null]}>
              <T size={14} style={{ flex: 1 }} lines={1}>
                {r.item}
              </T>
              <T size={14} weight="700">
                {r.low === r.high ? r.low.toLocaleString('en-US') : `${r.low.toLocaleString('en-US')}–${r.high.toLocaleString('en-US')}`}
              </T>
              <Pressable onPress={() => removePrice(r.gi, r.ri)} accessibilityRole="button" accessibilityLabel={`Remove ${r.item}`} hitSlop={8} style={styles.x}>
                <Ionicons name="close" size={16} color={O.muted} />
              </Pressable>
            </View>
          ))
        )}
      </View>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <TextInput value={item} onChangeText={setItem} placeholder="Item" placeholderTextColor={O.faint} style={[styles.input, { flex: 1.6 }]} accessibilityLabel="Price item" />
        <TextInput value={low} onChangeText={setLow} placeholder="From" placeholderTextColor={O.faint} keyboardType="decimal-pad" style={[styles.input, { flex: 1 }]} accessibilityLabel="Lowest price" />
        <TextInput value={high} onChangeText={setHigh} placeholder="To" placeholderTextColor={O.faint} keyboardType="decimal-pad" style={[styles.input, { flex: 1 }]} accessibilityLabel="Highest price" />
      </View>
      <OButton tone="soft" icon="add" label="Add price" onPress={addPrice} disabled={!item.trim() || num(low) == null} />
      <Label>EMERGENCY NUMBERS</Label>
      {f.emergency.map((e, i) => (
        <View key={i} style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
          <TextInput
            value={e.label}
            onChangeText={(v) => set({ emergency: f.emergency.map((x, j) => (j === i ? { ...x, label: v } : x)) })}
            placeholder="Who"
            placeholderTextColor={O.faint}
            style={[styles.input, { flex: 1.3 }]}
            accessibilityLabel="Emergency service"
          />
          <TextInput
            value={e.number}
            onChangeText={(v) => set({ emergency: f.emergency.map((x, j) => (j === i ? { ...x, number: v } : x)) })}
            placeholder="Number"
            placeholderTextColor={O.faint}
            keyboardType="phone-pad"
            style={[styles.input, { flex: 1 }]}
            accessibilityLabel={`${e.label || 'Emergency'} number`}
          />
          <Pressable onPress={() => set({ emergency: f.emergency.filter((_, j) => j !== i) })} accessibilityRole="button" accessibilityLabel="Remove" hitSlop={8} style={styles.x}>
            <Ionicons name="close" size={16} color={O.muted} />
          </Pressable>
        </View>
      ))}
      {f.emergency.length < 8 ? (
        <OButton tone="soft" icon="add" label="Add a number" onPress={() => set({ emergency: [...f.emergency, { label: f.emergency.length ? 'Tourist help' : 'Police', number: '' }] })} />
      ) : null}
    </OCard>
  );
}

// ---------- 4. top spots ----------
function Spots({ f, set, hasPin }: { f: AdminDestIn; set: (p: Partial<AdminDestIn>) => void; hasPin: boolean }) {
  const [kind, setKind] = useState(KINDS[0]);
  const [name, setName] = useState('');
  const [note, setNote] = useState('');
  return (
    <OCard style={{ padding: 18, gap: 14 }}>
      <Section title="Top things to do" sub="The spots travellers will want to see. Add 3 or more." />
      {!hasPin ? (
        <View style={[styles.well, { backgroundColor: O.amberBg }]}>
          <T size={13} color={O.amber} weight="600">
            Add the place on the map (step 1) first, so these show on the map too.
          </T>
        </View>
      ) : null}
      {f.spots.map((s, i) => (
        <View key={`${s.id ?? 'new'}-${i}`} style={[styles.well, { flexDirection: 'row', alignItems: 'center', gap: 12 }]}>
          <View style={{ flex: 1, gap: 2 }}>
            <T size={12} weight="700" color={O.blue}>
              {s.tag || 'Thing to do'}
            </T>
            <T size={15} weight="700">
              {s.name}
            </T>
            {s.note ? (
              <T size={13} color={O.muted}>
                {s.note}
              </T>
            ) : null}
          </View>
          <Pressable onPress={() => set({ spots: f.spots.filter((_, j) => j !== i) })} accessibilityRole="button" accessibilityLabel={`Remove ${s.name}`} hitSlop={8} style={styles.x}>
            <Ionicons name="close" size={18} color={O.muted} />
          </Pressable>
        </View>
      ))}
      <View style={styles.addSpot}>
        <T size={14} weight="700">
          Add a spot
        </T>
        <View style={styles.wrap}>
          {KINDS.map((k) => (
            <Pill key={k} small label={k} on={kind === k} onPress={() => setKind(k)} />
          ))}
        </View>
        <Field label="NAME" value={name} onChangeText={setName} placeholder="e.g. Kongo Mosque" />
        <Field label="ONE LINE" value={note} onChangeText={(v) => setNote(v.slice(0, 200))} placeholder="e.g. 16th-century mosque by the river mouth" />
        <OButton
          label="Add spot"
          icon="add"
          disabled={name.trim().length < 2 || !hasPin}
          onPress={() => {
            set({ spots: [...f.spots, { tag: kind, name: name.trim(), note: note.trim() }] });
            setName('');
            setNote('');
          }}
        />
      </View>
    </OCard>
  );
}

// ---------- 5. publish ----------
const MODES: { key: DestStatus; label: string; note: string }[] = [
  { key: 'draft', label: 'Draft', note: 'Only admins can see it. Keep working on it.' },
  {
    key: 'soon',
    label: 'Coming soon',
    note: 'Travellers see it in Explore with a Coming soon badge. They can save it and ask to be told when it opens. No trips or bookings yet.',
  },
  { key: 'live', label: 'Live now', note: 'Fully open: in Explore, search and maps. Travellers can plan trips and book places here.' },
];

function Publish({
  d,
  f,
  onChange,
  goTo,
  toast,
}: {
  d: AdminDestDetail;
  f: AdminDestIn;
  onChange: (x: AdminDestDetail) => void;
  goTo: (n: number) => void;
  toast: (m: string) => void;
}) {
  const [mode, setMode] = useState<DestStatus>(d.status === 'draft' ? 'soon' : d.status);
  const [notify, setNotify] = useState(!d.announced_at);
  const [busy, setBusy] = useState(false);
  const missing = d.checks.filter((c) => !c.done && !c.optional);
  const blocked = mode !== 'draft' && missing.length > 0;
  const same = mode === d.status;
  const label = mode === 'draft' ? 'Keep as a draft' : mode === 'soon' ? 'Publish as Coming soon' : 'Make it live';

  const publish = async () => {
    setBusy(true);
    try {
      const x = await api.admin.publish(d.slug, mode, mode !== 'draft' && notify);
      haptic.success();
      smooth();
      onChange(x);
      toast(mode === 'draft' ? 'Saved as a draft' : `${x.name} is ${mode === 'soon' ? 'coming soon' : 'live'}`);
    } catch (e) {
      dialog("Couldn't publish", errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={{ gap: 16 }}>
      <FadeIn>
        <OCard style={{ padding: 18, gap: 12 }}>
          <Section title="How travellers will see it" />
          <View style={styles.preview}>
            <Scene uri={d.photos[0] ? mediaUrl(d.photos[0].url) : null} seed={d.slug} style={{ height: 150 }}>
              <View style={{ position: 'absolute', left: 12, top: 12 }}>
                <View style={[styles.badge, { backgroundColor: mode === 'live' ? O.green : O.white }]}>
                  <T size={12} weight="700" color={mode === 'live' ? O.white : O.blue}>
                    {mode === 'live' ? 'New' : `Coming soon${f.opens_on ? ` · ${dayLabel(f.opens_on)}` : ''}`}
                  </T>
                </View>
              </View>
            </Scene>
            <View style={{ padding: 14, gap: 4 }}>
              <T size={20} weight="700" style={{ fontWeight: '800' }}>
                {f.name}
              </T>
              <T size={13} color={O.muted}>
                {[f.region, f.country].filter(Boolean).join(', ')}
                {f.interests.length ? ` · ${f.interests.map((i) => INTEREST[i].label).join(' · ')}` : ''}
              </T>
              <T size={14}>{f.tagline || 'Your one line shows here.'}</T>
            </View>
          </View>
        </OCard>
      </FadeIn>

      <FadeIn index={1}>
        <OCard style={{ padding: 18, gap: 4 }}>
          <Section title="Ready check" />
          {d.checks.map((c, i) => (
            <Pressable
              key={c.key}
              onPress={() => goTo(c.step)}
              accessibilityRole="button"
              accessibilityLabel={`${c.label}: ${c.done ? 'done' : c.optional ? 'optional' : 'to fix'}`}
              style={[styles.check, i ? styles.line : null]}
            >
              <View style={[styles.mark, { backgroundColor: c.done ? O.greenBg : c.optional ? O.greyBg : O.amberBg }]}>
                <T size={14} weight="700" color={c.done ? O.green : c.optional ? O.grey : O.amber}>
                  {c.done ? '✓' : c.optional ? '–' : '!'}
                </T>
              </View>
              <T size={14} weight="600" style={{ flex: 1 }}>
                {c.label}
              </T>
              <T size={12} weight="700" color={c.done ? O.green : c.optional ? O.grey : O.amber}>
                {c.done ? 'Done' : c.optional ? 'Optional' : 'Fix'}
              </T>
            </Pressable>
          ))}
        </OCard>
      </FadeIn>

      <FadeIn index={2}>
        <OCard style={{ padding: 18, gap: 10 }}>
          <Section title="Who can see it" />
          {MODES.map((m) => {
            const on = mode === m.key;
            return (
              <PressableScale
                key={m.key}
                haptic="select"
                onPress={() => setMode(m.key)}
                accessibilityRole="radio"
                accessibilityState={{ checked: on }}
                style={[styles.mode, on ? styles.modeOn : null]}
              >
                <View style={[styles.radio, { borderColor: on ? O.blue : '#94A3B8' }]}>{on ? <View style={styles.radioIn} /> : null}</View>
                <View style={{ flex: 1, gap: 2 }}>
                  <T size={15} weight="700">
                    {m.label}
                    {d.status === m.key ? '  · now' : ''}
                  </T>
                  <T size={13} color={O.muted}>
                    {m.note}
                  </T>
                </View>
              </PressableScale>
            );
          })}
          {mode !== 'draft' ? (
            <View style={styles.notify}>
              <View style={{ flex: 1, gap: 2 }}>
                <T size={15} weight="700">
                  Tell interested travellers
                </T>
                <T size={13} color={O.muted}>
                  {d.announced_at
                    ? 'They were told already. Turn on to tell them again.'
                    : `Sends one note to ${d.interested.toLocaleString('en-US')} travellers who like ${f.interests.slice(0, 2).map((i) => INTEREST[i].label.toLowerCase()).join(' and ') || 'these moods'}. Only important news vibrates.`}
                </T>
              </View>
              <Switch value={notify} onValueChange={setNotify} trackColor={{ true: O.blue, false: '#CBD5E1' }} thumbColor={O.white} accessibilityLabel="Tell interested travellers" />
            </View>
          ) : null}
        </OCard>
      </FadeIn>

      {d.status !== 'draft' && same ? (
        <View style={[styles.well, { backgroundColor: O.greenBg }]}>
          <T size={15} weight="700" color={O.green}>
            {d.name} is {d.status === 'soon' ? 'coming soon' : 'live'}
          </T>
          <T size={13} color="#14532D">
            {d.followers} {d.followers === 1 ? 'traveller is' : 'travellers are'} waiting · {d.places} {d.places === 1 ? 'place' : 'places'} on Romoa here.
          </T>
        </View>
      ) : null}
      {blocked ? (
        <T size={13} color={O.amber} weight="600">
          Still to do: {missing.map((m) => m.label.toLowerCase()).join('; ')}.
        </T>
      ) : null}
      <OButton big label={label} icon={mode === 'draft' ? 'save-outline' : 'rocket-outline'} disabled={blocked || (same && !(mode !== 'draft' && notify && !d.announced_at))} busy={busy} onPress={publish} />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  thumb: { width: '31%', height: 96, borderRadius: 14, overflow: 'hidden', borderWidth: 3, borderColor: 'transparent', backgroundColor: O.soft },
  num: { position: 'absolute', left: 6, top: 6, minWidth: 22, height: 22, paddingHorizontal: 6, borderRadius: 11, backgroundColor: 'rgba(255,255,255,0.94)', alignItems: 'center', justifyContent: 'center' },
  addOuter: { width: '31%' },
  add: { height: 96, borderRadius: 14, borderWidth: 2, borderStyle: 'dashed', borderColor: O.blueLine, backgroundColor: O.blueBg, alignItems: 'center', justifyContent: 'center', gap: 2 },
  capBar: { position: 'absolute', left: 0, right: 0, bottom: 0, padding: 12, backgroundColor: 'rgba(15,23,42,0.45)' },
  well: { padding: 14, borderRadius: 16, backgroundColor: O.fill, gap: 10 },
  months: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  month: { minHeight: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  priceRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10 },
  line: { borderTopWidth: 1, borderTopColor: O.line },
  x: { width: 30, height: 30, borderRadius: 15, backgroundColor: O.white, alignItems: 'center', justifyContent: 'center' },
  input: { minHeight: 48, borderRadius: 14, backgroundColor: O.fill, paddingHorizontal: 12, fontSize: 15, color: O.ink },
  addSpot: { padding: 14, borderRadius: 16, borderWidth: 2, borderStyle: 'dashed', borderColor: O.blueLine, gap: 12 },
  preview: { borderRadius: 20, overflow: 'hidden', borderWidth: 1, borderColor: O.line, backgroundColor: O.white },
  badge: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999 },
  check: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 },
  mark: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  mode: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 16, backgroundColor: O.fill },
  modeOn: { backgroundColor: O.blueBg, borderWidth: 2, borderColor: O.blue, padding: 12 },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  radioIn: { width: 10, height: 10, borderRadius: 5, backgroundColor: O.blue },
  notify: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 16, backgroundColor: O.fill, marginTop: 4 },
});

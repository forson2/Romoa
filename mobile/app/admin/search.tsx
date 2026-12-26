import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { AdminScreen, AdminTop, O, OSeg, usd } from '../../src/admin';
import { api } from '../../src/api';
import type { AdminBizRow, AdminBookingRow, AdminPersonRow } from '../../src/types';
import { FadeIn, PressableScale, T } from '../../src/ui';

interface Hit {
  key: string;
  tag: string;
  ink: string;
  bg: string;
  title: string;
  sub: string;
  href: string;
}

/** Find any person, place or booking. A booking code like RMA-48213 works too. */
export default function AdminSearch() {
  const [q, setQ] = useState('');
  const [scope, setScope] = useState<'all' | 'people' | 'places' | 'bookings'>('all');
  const [hits, setHits] = useState<Hit[]>([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) {
      setHits([]);
      return;
    }
    let live = true;
    const t = setTimeout(async () => {
      setBusy(true);
      const low = term.toLowerCase();
      const [people, places, bookings] = await Promise.all([
        api.admin.people('travellers', term).catch(() => [] as AdminPersonRow[]),
        Promise.all((['live', 'waiting', 'suspended'] as const).map((tab) => api.admin.businesses(tab).then((r) => r.items).catch(() => [] as AdminBizRow[]))).then((l) => l.flat()),
        api.admin.bookings(term).catch(() => [] as AdminBookingRow[]),
      ]);
      if (!live) return;
      setHits([
        ...places
          .filter((b) => `${b.name} ${b.city ?? ''} ${b.owner_name} ${b.owner_email}`.toLowerCase().includes(low))
          .slice(0, 8)
          .map((b) => ({ key: `b${b.id}`, tag: 'PLACE', ink: O.blue, bg: O.blueBg, title: b.name, sub: [b.city, b.status, b.owner_name].filter(Boolean).join(' · '), href: `/admin-business/${b.id}` })),
        ...people.slice(0, 8).map((p) => ({ key: `p${p.id}`, tag: 'PERSON', ink: O.grey, bg: O.greyBg, title: p.name, sub: [p.email, p.city].filter(Boolean).join(' · '), href: `/admin-person/${p.id}` })),
        ...bookings.slice(0, 8).map((b) => ({ key: `k${b.id}`, tag: 'BOOKING', ink: b.status === 'cancelled' ? O.red : O.green, bg: b.status === 'cancelled' ? O.redBg : O.greenBg, title: b.ref, sub: `${b.guest} · ${b.place} · ${usd(b.total_cents)}`, href: `/admin-booking/${b.id}` })),
      ]);
      setBusy(false);
    }, 350);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [q]);

  const shown = hits.filter((h) => scope === 'all' || (scope === 'people' && h.tag === 'PERSON') || (scope === 'places' && h.tag === 'PLACE') || (scope === 'bookings' && h.tag === 'BOOKING'));

  return (
    <AdminScreen>
      <AdminTop kicker="FIND ANYTHING" title="Search" sub="People, places and bookings" />
      <View style={styles.pad}>
        <View style={styles.box}>
          <Ionicons name="search" size={19} color={O.ink} />
          <TextInput value={q} onChangeText={setQ} placeholder="A name, email, place or booking code" placeholderTextColor={O.faint} autoCapitalize="none" autoCorrect={false} accessibilityLabel="Search" style={styles.input} />
          {q ? (
            <PressableScale onPress={() => setQ('')} accessibilityLabel="Clear" style={styles.clear}>
              <Ionicons name="close" size={14} color={O.muted} />
            </PressableScale>
          ) : null}
        </View>
        <OSeg
          value={scope}
          onChange={setScope}
          options={[
            { key: 'all', label: 'All' },
            { key: 'places', label: 'Places' },
            { key: 'people', label: 'People' },
            { key: 'bookings', label: 'Bookings' },
          ]}
        />
        {q.trim().length >= 2 ? (
          <T size={12} weight="700" color={O.faint} style={{ letterSpacing: 1 }}>
            {busy ? 'SEARCHING…' : `${shown.length} RESULTS`}
          </T>
        ) : (
          <View style={styles.tip}>
            <Ionicons name="key-outline" size={17} color={O.blue} />
            <T size={13} color={O.blueDark} style={{ flex: 1, lineHeight: 19 }}>
              Paste a booking code, an email or a phone number to jump straight to it.
            </T>
          </View>
        )}
        {shown.length ? (
          <View style={styles.card}>
            {shown.map((h, i) => (
              <FadeIn key={h.key} index={Math.min(i, 6)}>
                <PressableScale onPress={() => router.push(h.href as never)} accessibilityRole="button" style={[styles.row, i === shown.length - 1 && { borderBottomWidth: 0 }]}>
                  <View style={{ flex: 1, gap: 3 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                      <View style={[styles.tag, { backgroundColor: h.bg }]}>
                        <T size={10} weight="700" color={h.ink}>
                          {h.tag}
                        </T>
                      </View>
                      <T size={15} weight="600" lines={1} style={{ flex: 1 }}>
                        {h.title}
                      </T>
                    </View>
                    <T size={13} color={O.muted} lines={1}>
                      {h.sub}
                    </T>
                  </View>
                  <Ionicons name="chevron-forward" size={16} color={O.faint} />
                </PressableScale>
              </FadeIn>
            ))}
          </View>
        ) : null}
      </View>
    </AdminScreen>
  );
}

const styles = StyleSheet.create({
  pad: { paddingHorizontal: 20, paddingTop: 16, gap: 12 },
  box: { height: 48, borderRadius: 10, borderWidth: 1.5, borderColor: O.ink, backgroundColor: O.white, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14 },
  input: { flex: 1, fontSize: 16, color: O.ink, paddingVertical: 0 },
  clear: { width: 28, height: 28, borderRadius: 14, backgroundColor: O.greyBg, alignItems: 'center', justifyContent: 'center' },
  tip: { flexDirection: 'row', gap: 10, padding: 12, borderRadius: 10, backgroundColor: O.blueBg },
  card: { borderRadius: 12, backgroundColor: O.white, borderWidth: 1, borderColor: O.line, paddingHorizontal: 14 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: O.line },
  tag: { height: 18, paddingHorizontal: 6, borderRadius: 4, justifyContent: 'center' },
});

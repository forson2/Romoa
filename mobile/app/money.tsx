import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { FlatList, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAuth } from '../src/auth';
import { fetchOrCached, readCache, writeCache } from '../src/cache';
import { useHere } from '../src/here';
import { ago } from '../src/kit';
import { useTrips } from '../src/trips';
import { C, Card, Chip, FadeIn, H1, PressableScale, RoundButton, Screen, T, haptic, smooth } from '../src/ui';
import { COUNTRIES, CURRENCIES, type Currency, countryByCode, countryByName, currencyInfo } from '../src/world';

// Used only until the first time the app gets real rates. Rough, and labelled as such.
const STARTER: Record<string, number> = {
  USD: 1, EUR: 0.86, GBP: 0.75, KES: 129, TZS: 2450, UGX: 3650, RWF: 1450, ZAR: 17.5, MAD: 9.1, EGP: 48, AED: 3.67, TRY: 42,
  GEL: 2.7, ALL: 84, ISK: 125, JPY: 150, THB: 33, VND: 26000, IDR: 16500, BRL: 5.4, ARS: 1450, MXN: 18.5, PEN: 3.5, INR: 88,
  CNY: 7.1, NGN: 1500, GHS: 11, CAD: 1.38, AUD: 1.52, CHF: 0.8,
};
// The money of Romoa's destinations, for "Your money around the world".
const AROUND = ['USD', 'EUR', 'GBP', 'KES', 'TZS', 'ZAR', 'MAD', 'EGP', 'AED', 'TRY', 'JPY', 'THB', 'IDR', 'VND', 'INR', 'BRL', 'MXN', 'ARS', 'PEN', 'ISK', 'GEL', 'RWF'];
const RECENT = 'money-recent';

async function loadRates(): Promise<Record<string, number>> {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 8000);
  try {
    const res = await fetch('https://open.er-api.com/v6/latest/USD', { signal: ctl.signal });
    const data = (await res.json()) as { result?: string; rates?: Record<string, number> };
    if (!res.ok || data.result !== 'success' || !data.rates) throw new Error('rates unavailable');
    return data.rates;
  } finally {
    clearTimeout(timer);
  }
}

/** Whole numbers for currencies where 1 unit is worth little. */
const fmt = (n: number, perUsd: number | undefined) => {
  const digits = (perUsd ?? 1) >= 50 || Math.abs(n) >= 100000 ? 0 : 2;
  return n.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });
};

export default function Money() {
  const { current } = useTrips();
  const { user } = useAuth();
  const { here, status: hereStatus, retry: findMe } = useHere();
  const home = user?.prefs?.currency ?? 'USD';
  const tripMoney = countryByName(current?.destination.country)?.currency;
  const hereCountry = countryByCode(here?.country);
  const localMoney = hereCountry?.currency ?? tripMoney ?? null;

  const [from, setFrom] = useState(home);
  const [to, setTo] = useState(localMoney && localMoney !== home ? localMoney : home === 'USD' ? 'EUR' : 'USD');
  const [picked, setPicked] = useState(false);
  const [amount, setAmount] = useState('100');
  const [rates, setRates] = useState<Record<string, number>>(STARTER);
  const [status, setStatus] = useState<{ at: number | null; offline: boolean; starter: boolean }>({ at: null, offline: false, starter: true });
  const [picker, setPicker] = useState<'from' | 'to' | null>(null);
  const [recent, setRecent] = useState<string[]>([]);

  // When we learn where the traveller is, show their local money (unless they already chose).
  useEffect(() => {
    if (picked || !localMoney) return;
    if (localMoney === from) setTo(from === 'USD' ? 'EUR' : 'USD');
    else setTo(localMoney);
  }, [localMoney]); // eslint-disable-line react-hooks/exhaustive-deps

  const refresh = useCallback(async () => {
    try {
      const r = await fetchOrCached('rates-usd', loadRates);
      setRates({ ...STARTER, ...r.data });
      setStatus({ at: r.at, offline: r.offline, starter: false });
    } catch {
      setStatus((s) => ({ ...s, offline: true }));
    }
  }, []);
  useEffect(() => {
    refresh();
    readCache<string[]>(RECENT).then((c) => c && setRecent(c.data));
  }, [refresh]);

  const value = Number(amount.replace(/,/g, '')) || 0;
  const has = (c: string) => rates[c] != null;
  const rate = has(to) && has(from) ? rates[to] / rates[from] : null;
  const out = rate == null ? null : value * rate;

  const choose = (side: 'from' | 'to', code: string) => {
    smooth();
    haptic.select();
    setPicked(true);
    if (side === 'from') {
      if (code === to) setTo(from);
      setFrom(code);
    } else {
      if (code === from) setFrom(to);
      setTo(code);
    }
    const next = [code, ...recent.filter((x) => x !== code)].slice(0, 8);
    setRecent(next);
    writeCache(RECENT, next);
    setPicker(null);
  };
  const swap = () => {
    haptic.select();
    smooth();
    setPicked(true);
    setFrom(to);
    setTo(from);
  };

  const perFrom = rates[from] ?? 1;
  // Round amounts that make sense for the money you pay with.
  const quick = useMemo(() => {
    const base = perFrom >= 1000 ? 1000 : perFrom >= 50 ? 100 : 1;
    return [1, 5, 10, 20, 50, 100].map((x) => x * base);
  }, [perFrom]);

  const suggested = [localMoney, home, tripMoney, 'USD', 'EUR', 'GBP', ...recent].filter((c, i, a): c is string => !!c && a.indexOf(c) === i && has(c));

  return (
    <Screen background={C.page} bottomSpace={40} onRefresh={refresh}>
      <View style={styles.pad}>
        <FadeIn style={{ gap: 14 }}>
          <RoundButton icon="chevron-back" label="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
          <H1>Money</H1>
          <T color={C.muted} style={{ marginTop: -10 }}>
            {status.starter
              ? 'Rough rates until you go online once'
              : status.offline
                ? `Offline · rates from ${ago(new Date(status.at ?? Date.now()).toISOString())}`
                : `Live rates for ${Object.keys(rates).length} currencies · saved for offline use`}
          </T>
        </FadeIn>

        {hereCountry ? (
          <PressableScale
            onPress={() => {
              if (hereCountry.currency !== to) choose('to', hereCountry.currency);
            }}
            accessibilityRole="button"
            style={styles.here}
          >
            <Ionicons name="location" size={16} color={C.primary} />
            <T size={13} weight="600" color={C.primary} style={{ flex: 1 }}>
              You're in {hereCountry.name} · local money is {currencyInfo(hereCountry.currency)?.name ?? hereCountry.currency}
            </T>
            {to !== hereCountry.currency ? (
              <T size={12} weight="700" color={C.primary}>
                Use
              </T>
            ) : null}
          </PressableScale>
        ) : hereStatus === 'off' || hereStatus === 'failed' ? (
          <PressableScale onPress={findMe} accessibilityRole="button" style={styles.here}>
            <Ionicons name="location-outline" size={16} color={C.muted} />
            <T size={13} color={C.muted} style={{ flex: 1 }}>
              Turn on location to pick your local money for you
            </T>
            <T size={12} weight="700" color={C.primary}>
              Try again
            </T>
          </PressableScale>
        ) : null}

        <FadeIn index={1}>
          <Card style={styles.box}>
            <T size={13} weight="700" color={C.faint}>
              YOU PAY
            </T>
            <View style={styles.amountRow}>
              <CurrencyButton code={from} onPress={() => setPicker('from')} />
              <TextInput
                value={amount}
                onChangeText={(v) => setAmount(v.replace(/[^\d.,]/g, ''))}
                keyboardType="decimal-pad"
                style={styles.amount}
                accessibilityLabel={`Amount in ${from}`}
                selectTextOnFocus
              />
            </View>

            <View style={styles.swapRow}>
              <View style={styles.line} />
              <PressableScale onPress={swap} style={styles.swap} accessibilityLabel="Swap currencies">
                <Ionicons name="swap-vertical" size={20} color={C.white} />
              </PressableScale>
              <View style={styles.line} />
            </View>

            <T size={13} weight="700" color={C.faint}>
              THAT IS
            </T>
            <View style={styles.amountRow}>
              <CurrencyButton code={to} onPress={() => setPicker('to')} />
              <T size={32} weight="700" style={{ flex: 1, lineHeight: 40, textAlign: 'right' }} lines={1}>
                {out == null ? '—' : fmt(out, rates[to])}
              </T>
            </View>
            <T size={13} color={C.muted}>
              {rate == null
                ? `No rate for ${!has(from) ? from : to} yet. Go online once to get it.`
                : `1 ${from} = ${rate < 0.01 ? rate.toPrecision(3) : fmt(rate, rate >= 50 ? 100 : 1)} ${to}  ·  1 ${to} = ${1 / rate < 0.01 ? (1 / rate).toPrecision(3) : fmt(1 / rate, 1 / rate >= 50 ? 100 : 1)} ${from}`}
            </T>
            {suggested.length ? (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
                {suggested.map((c) => (
                  <Chip key={c} small tone="blue" label={`${currencyInfo(c)?.flag ?? ''} ${c}`} on={c === to} onPress={() => choose('to', c)} />
                ))}
              </ScrollView>
            ) : null}
          </Card>
        </FadeIn>

        {rate != null ? (
          <FadeIn index={2} style={{ gap: 10 }}>
            <T size={18} weight="700">
              Quick look
            </T>
            <Card style={{ paddingVertical: 4 }}>
              {quick.map((q, i) => (
                <View key={q} style={[styles.quick, i > 0 && styles.divider]}>
                  <T weight="600">
                    {fmt(q, rates[from])} {from}
                  </T>
                  <T weight="700" color={C.primary}>
                    {fmt(q * rate, rates[to])} {to}
                  </T>
                </View>
              ))}
            </Card>
          </FadeIn>
        ) : null}

        <FadeIn index={3} style={{ gap: 10 }}>
          <T size={18} weight="700">
            {fmt(value, rates[from])} {from} around the world
          </T>
          <Card style={{ paddingVertical: 4 }}>
            {AROUND.filter((c) => c !== from && has(c) && has(from)).map((c, i) => {
              const info = currencyInfo(c);
              return (
                <PressableScale key={c} haptic={false} onPress={() => choose('to', c)} accessibilityRole="button" style={[styles.quick, i > 0 && styles.divider]}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
                    <T size={20}>{info?.flag}</T>
                    <View style={{ flex: 1 }}>
                      <T weight="600">{c}</T>
                      <T size={12} color={C.faint} lines={1}>
                        {info?.name}
                      </T>
                    </View>
                  </View>
                  <T weight="700" color={c === to ? C.primary : C.ink}>
                    {fmt((value * rates[c]) / rates[from], rates[c])}
                  </T>
                </PressableScale>
              );
            })}
          </Card>
          <T size={13} color={C.faint}>
            Banks and exchange shops add their own fee, so expect a little less than this. Tap any row to convert to it.
          </T>
        </FadeIn>
      </View>

      <CurrencyPicker
        open={picker != null}
        title={picker === 'from' ? 'You pay with' : 'Convert to'}
        current={picker === 'from' ? from : to}
        suggested={suggested}
        available={has}
        onPick={(c) => picker && choose(picker, c)}
        onClose={() => setPicker(null)}
      />
    </Screen>
  );
}

function CurrencyButton({ code, onPress }: { code: string; onPress: () => void }) {
  const info = currencyInfo(code);
  return (
    <PressableScale onPress={onPress} accessibilityRole="button" accessibilityLabel={`${info?.name ?? code}. Change currency`} style={styles.curBtn}>
      <T size={22}>{info?.flag ?? '💱'}</T>
      <T size={17} weight="700">
        {code}
      </T>
      <Ionicons name="chevron-down" size={16} color={C.muted} />
    </PressableScale>
  );
}

function CurrencyPicker({
  open,
  title,
  current,
  suggested,
  available,
  onPick,
  onClose,
}: {
  open: boolean;
  title: string;
  current: string;
  suggested: string[];
  available: (c: string) => boolean;
  onPick: (c: string) => void;
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  const [q, setQ] = useState('');
  useEffect(() => {
    if (!open) setQ('');
  }, [open]);
  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    const all = CURRENCIES.filter((c) => !s || c.code.toLowerCase().includes(s) || c.name.toLowerCase().includes(s));
    // Searching by country works too: "kenya" finds KES.
    if (s.length >= 3)
      for (const c of COUNTRIES.filter((x) => x.name.toLowerCase().includes(s)))
        if (!all.some((x) => x.code === c.currency)) {
          const info = currencyInfo(c.currency);
          if (info) all.push(info);
        }
    return all;
  }, [q]);
  const top = !q.trim() ? suggested.map((c) => currencyInfo(c)).filter((c): c is Currency => !!c) : [];

  const row = (c: Currency) => {
    const ok = available(c.code);
    return (
      <Pressable
        key={c.code}
        onPress={() => ok && onPick(c.code)}
        accessibilityRole="button"
        accessibilityState={{ selected: c.code === current, disabled: !ok }}
        style={({ pressed }) => [styles.pickRow, pressed && { backgroundColor: C.soft }]}
      >
        <T size={24}>{c.flag}</T>
        <View style={{ flex: 1 }}>
          <T weight="700" color={ok ? C.ink : C.faint}>
            {c.code}
          </T>
          <T size={13} color={C.muted} lines={1}>
            {c.name}
            {ok ? '' : ' · no rate yet'}
          </T>
        </View>
        {c.code === current ? <Ionicons name="checkmark-circle" size={22} color={C.primary} /> : null}
      </Pressable>
    );
  };

  return (
    <Modal visible={open} animationType="slide" transparent onRequestClose={onClose}>
      <Pressable style={styles.scrim} onPress={onClose} accessibilityLabel="Close" />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={[styles.sheet, { paddingBottom: insets.bottom + 10 }]}>
        <View style={styles.grab} />
        <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, gap: 10 }}>
          <T size={20} weight="700" style={{ flex: 1 }}>
            {title}
          </T>
          <RoundButton icon="close" label="Close" onPress={onClose} />
        </View>
        <View style={styles.search}>
          <Ionicons name="search" size={18} color={C.muted} />
          <TextInput
            value={q}
            onChangeText={setQ}
            placeholder="Search a currency or country"
            placeholderTextColor={C.faint}
            style={{ flex: 1, fontSize: 16, color: C.ink, paddingVertical: 10 }}
            autoCorrect={false}
            accessibilityLabel="Search a currency or country"
          />
        </View>
        <FlatList
          data={list}
          keyExtractor={(c) => c.code}
          keyboardShouldPersistTaps="handled"
          initialNumToRender={20}
          ListHeaderComponent={
            top.length ? (
              <View>
                <T size={12} weight="700" color={C.faint} style={styles.pickHead}>
                  SUGGESTED
                </T>
                {top.map(row)}
                <T size={12} weight="700" color={C.faint} style={styles.pickHead}>
                  ALL CURRENCIES
                </T>
              </View>
            ) : null
          }
          renderItem={({ item }) => row(item)}
          ListEmptyComponent={
            <T color={C.muted} style={{ padding: 20 }}>
              No currency called “{q.trim()}”.
            </T>
          }
        />
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  pad: { paddingHorizontal: 20, gap: 18 },
  box: { padding: 18, gap: 10 },
  here: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 10, borderRadius: 14, backgroundColor: C.soft, minHeight: 44 },
  amountRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  amount: { flex: 1, fontSize: 32, fontWeight: '700', color: C.ink, paddingVertical: 2, textAlign: 'right' },
  curBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 14, backgroundColor: C.page, borderWidth: 1, borderColor: C.line, minHeight: 44 },
  swapRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginVertical: 4 },
  line: { flex: 1, height: 1, backgroundColor: C.line },
  swap: { width: 44, height: 44, borderRadius: 22, backgroundColor: C.primary, alignItems: 'center', justifyContent: 'center' },
  quick: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 13, gap: 10 },
  divider: { borderTopWidth: 1, borderTopColor: C.line },
  scrim: { flex: 1, backgroundColor: 'rgba(15,23,42,0.35)' },
  sheet: { maxHeight: '85%', backgroundColor: C.white, borderTopLeftRadius: 26, borderTopRightRadius: 26, paddingTop: 8, gap: 10 },
  grab: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3, backgroundColor: C.line },
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, marginHorizontal: 20, paddingHorizontal: 12, borderRadius: 14, backgroundColor: C.page },
  pickHead: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 4, letterSpacing: 0.4 },
  pickRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 20, paddingVertical: 10, minHeight: 56 },
});

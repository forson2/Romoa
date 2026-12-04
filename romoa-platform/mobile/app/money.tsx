import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ScrollView, StyleSheet, TextInput, View } from 'react-native';

import { fetchOrCached } from '../src/cache';
import { ago } from '../src/kit';
import { useTrips } from '../src/trips';
import { C, Card, Chip, FadeIn, H1, PressableScale, RoundButton, Screen, T, haptic, smooth } from '../src/ui';

const CURRENCIES = [
  { code: 'USD', name: 'US dollar', flag: '🇺🇸' },
  { code: 'KES', name: 'Kenyan shilling', flag: '🇰🇪' },
  { code: 'TZS', name: 'Tanzanian shilling', flag: '🇹🇿' },
  { code: 'JPY', name: 'Japanese yen', flag: '🇯🇵' },
  { code: 'EUR', name: 'Euro', flag: '🇪🇺' },
  { code: 'GBP', name: 'British pound', flag: '🇬🇧' },
] as const;
type Code = (typeof CURRENCIES)[number]['code'];

// Used only until the first time the app gets real rates. Rough, and labelled as such.
const STARTER: Record<Code, number> = { USD: 1, KES: 129, TZS: 2450, JPY: 150, EUR: 0.86, GBP: 0.75 };

const LOCAL: Record<string, Code> = { mombasa: 'KES', zanzibar: 'TZS', kyoto: 'JPY', lisbon: 'EUR' };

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

const fmt = (n: number, code: Code) => {
  const digits = code === 'JPY' || code === 'KES' || code === 'TZS' ? 0 : 2;
  return n.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });
};

export default function Money() {
  const { current } = useTrips();
  const local = LOCAL[current?.destination.slug ?? ''] ?? 'KES';
  const [from, setFrom] = useState<Code>('USD');
  const [to, setTo] = useState<Code>(local);
  const [amount, setAmount] = useState('100');
  const [rates, setRates] = useState<Record<string, number>>(STARTER);
  const [status, setStatus] = useState<{ at: number | null; offline: boolean; starter: boolean }>({ at: null, offline: false, starter: true });

  const refresh = useCallback(async () => {
    try {
      const r = await fetchOrCached('rates-usd', loadRates);
      setRates(r.data);
      setStatus({ at: r.at, offline: r.offline, starter: false });
    } catch {
      setStatus((s) => ({ ...s, offline: true }));
    }
  }, []);
  useEffect(() => {
    refresh();
  }, [refresh]);

  const value = Number(amount.replace(/,/g, '')) || 0;
  const rate = (rates[to] ?? STARTER[to]) / (rates[from] ?? STARTER[from]);
  const out = value * rate;

  const swap = () => {
    haptic.select();
    smooth();
    setFrom(to);
    setTo(from);
  };

  const quick = from === 'USD' || from === 'EUR' || from === 'GBP' ? [1, 5, 10, 20, 50, 100] : [100, 500, 1000, 2000, 5000, 10000];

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
                : 'Live rates · saved for offline use'}
          </T>
        </FadeIn>

        <FadeIn index={1}>
          <Card style={styles.box}>
            <T size={13} weight="700" color={C.faint}>
              YOU PAY
            </T>
            <View style={styles.amountRow}>
              <T size={26}>{CURRENCIES.find((c) => c.code === from)?.flag}</T>
              <TextInput
                value={amount}
                onChangeText={(v) => setAmount(v.replace(/[^\d.,]/g, ''))}
                keyboardType="decimal-pad"
                style={styles.amount}
                accessibilityLabel={`Amount in ${from}`}
                selectTextOnFocus
              />
              <T size={18} weight="700" color={C.muted}>
                {from}
              </T>
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
              {CURRENCIES.map((c) => (
                <Chip key={c.code} small label={c.code} on={c.code === from} onPress={() => { smooth(); if (c.code === to) setTo(from); setFrom(c.code); }} />
              ))}
            </ScrollView>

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
              <T size={26}>{CURRENCIES.find((c) => c.code === to)?.flag}</T>
              <T size={34} weight="700" style={{ flex: 1, lineHeight: 42 }} lines={1}>
                {fmt(out, to)}
              </T>
              <T size={18} weight="700" color={C.muted}>
                {to}
              </T>
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
              {CURRENCIES.map((c) => (
                <Chip key={c.code} small tone="blue" label={c.code} on={c.code === to} onPress={() => { smooth(); if (c.code === from) setFrom(to); setTo(c.code); }} />
              ))}
            </ScrollView>
            <T size={13} color={C.muted}>
              1 {from} = {rate < 1 ? rate.toPrecision(3) : fmt(rate, 'USD')} {to}
            </T>
          </Card>
        </FadeIn>

        <FadeIn index={2} style={{ gap: 10 }}>
          <T size={18} weight="700">
            Quick look
          </T>
          <Card style={{ paddingVertical: 4 }}>
            {quick.map((q, i) => (
              <View key={q} style={[styles.quick, i > 0 && styles.divider]}>
                <T weight="600">
                  {fmt(q, from)} {from}
                </T>
                <T weight="700" color={C.primary}>
                  {fmt(q * rate, to)} {to}
                </T>
              </View>
            ))}
          </Card>
          <T size={13} color={C.faint}>
            Banks and exchange shops add their own fee, so expect a little less than this.
          </T>
        </FadeIn>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  pad: { paddingHorizontal: 20, gap: 18 },
  box: { padding: 18, gap: 10 },
  amountRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  amount: { flex: 1, fontSize: 34, fontWeight: '700', color: C.ink, paddingVertical: 2 },
  swapRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginVertical: 4 },
  line: { flex: 1, height: 1, backgroundColor: C.line },
  swap: { width: 44, height: 44, borderRadius: 22, backgroundColor: C.primary, alignItems: 'center', justifyContent: 'center' },
  quick: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 13 },
  divider: { borderTopWidth: 1, borderTopColor: C.line },
});

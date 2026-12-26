import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { Image, StyleSheet, View } from 'react-native';

import { api, mediaUrl } from './api';
import type { Fit } from './fit';
import { money } from './format';
import { soonLabel } from './kit';
import { type NeedOption, needMet } from './needs';
import type { DestinationCard } from './types';
import { C, PressableScale, T } from './ui';

export const TINTS = ['#DBEAFE', '#CCFBF1', '#FEF3C7', '#FCE7F3', '#E0E7FF'];

/** A need chip: navy with a tick when chosen. */
export function NeedChip({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  return (
    <PressableScale
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      style={[styles.chip, on && styles.chipOn]}
    >
      {on ? <Ionicons name="checkmark" size={13} color={C.white} /> : null}
      <T size={13} weight="600" color={on ? C.white : C.ink}>
        {label}
      </T>
    </PressableScale>
  );
}

/** One destination as a boxed card: photo, fit, save, then name, price, season and why it fits. */
export function PlaceCard({ d, i, fit, needs, extra }: { d: DestinationCard; i: number; fit: Fit; needs: NeedOption[]; extra?: ReactNode }) {
  const [saved, setSaved] = useState(d.saved);
  const soon = soonLabel(d);
  const met = needs.filter((o) => needMet(d, o));
  const missing = needs.filter((o) => !needMet(d, o));
  const why = [
    needs.length ? (met.length === needs.length ? `All ${needs.length} of your needs` : `${met.length} of ${needs.length} needs`) : null,
    ...fit.reasons.filter((r) => !/needs/.test(r)).slice(0, needs.length ? 1 : 2),
  ]
    .filter(Boolean)
    .join(' · ');
  const toggleSave = async () => {
    const on = !saved;
    setSaved(on);
    try {
      await api.saveDestination(d.slug, on);
    } catch {
      setSaved(!on);
    }
  };
  return (
    <PressableScale
      onPress={() => router.push(`/destination/${d.slug}`)}
      scaleTo={0.98}
      accessibilityRole="button"
      accessibilityLabel={`${d.name}, ${d.country}. ${fit.score}% fit. ${why}`}
      style={styles.card}
    >
      <View style={[styles.photo, { backgroundColor: TINTS[i % TINTS.length] }]}>
        {d.cover_url ? <Image source={{ uri: mediaUrl(d.cover_url) }} style={StyleSheet.absoluteFill} accessibilityIgnoresInvertColors /> : null}
        <View style={styles.fitPill}>
          <T size={13} weight="700" color={soon ? C.amberInk : C.primary}>
            {soon ?? `${fit.score}% fit`}
          </T>
        </View>
        <PressableScale onPress={toggleSave} accessibilityRole="button" accessibilityLabel={saved ? `Remove ${d.name} from saved` : `Save ${d.name}`} style={styles.saveBtn}>
          <Ionicons name={saved ? 'bookmark' : 'bookmark-outline'} size={18} color={C.ink} />
        </PressableScale>
      </View>
      <View style={styles.cardBody}>
        <View style={styles.between}>
          <T size={19} weight="700" style={{ letterSpacing: -0.3, flex: 1 }} lines={1}>
            {d.name}
          </T>
          {d.from_price_cents != null && d.currency ? (
            <T size={13} color={C.muted}>
              from{' '}
              <T size={16} weight="700">
                {money(d.from_price_cents, d.currency)}
              </T>{' '}
              / night
            </T>
          ) : null}
        </View>
        <T size={13} color={C.muted}>
          {[d.country, d.best_months ? `Best ${d.best_months}` : null].filter(Boolean).join(' · ')}
        </T>
        {why ? (
          <View style={styles.why}>
            <Ionicons name="checkmark" size={14} color={C.green} />
            <T size={13} weight="600" color={C.green} lines={2} style={{ flex: 1 }}>
              {why}
            </T>
          </View>
        ) : null}
        {missing[0] ? (
          <T size={12} weight="600" color={C.amberInk}>
            {missing[0].label}: not listed here yet
          </T>
        ) : null}
        {extra}
      </View>
    </PressableScale>
  );
}


const styles = StyleSheet.create({
  between: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
  chip: { height: 36, paddingHorizontal: 12, borderRadius: 18, borderWidth: 1.5, borderColor: C.line, backgroundColor: C.white, flexDirection: 'row', alignItems: 'center', gap: 6 },
  chipOn: { backgroundColor: C.ink, borderColor: C.ink },
  card: { borderRadius: 20, backgroundColor: C.white, borderWidth: 1, borderColor: C.line, overflow: 'hidden' },
  photo: { height: 170, overflow: 'hidden' },
  fitPill: { position: 'absolute', top: 12, left: 12, height: 28, paddingHorizontal: 10, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.95)', justifyContent: 'center' },
  saveBtn: { position: 'absolute', top: 10, right: 10, width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.95)', alignItems: 'center', justifyContent: 'center' },
  cardBody: { paddingHorizontal: 16, paddingTop: 14, paddingBottom: 16, gap: 6 },
  why: { flexDirection: 'row', alignItems: 'flex-start', gap: 6 },
});

/** Shared pieces for the business tools: back header, listing picker, on/off switch and − value + rows. */
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { type ReactNode, useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { api, errorMessage } from './api';
import type { Listing } from './types';
import { PressableScale, T } from './ui';
import { H as C } from './host';

let remembered: string | null = null;

/** The owner's listings and the one being worked on. The choice is remembered between the tools. */
export function useListing() {
  const [listings, setListings] = useState<Listing[] | null>(null);
  const [id, setIdState] = useState<string | null>(remembered);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => {
    setError(null);
    try {
      const all = await api.biz.listings();
      setListings(all);
      const keep = all.find((l) => l.id === remembered) ?? all.find((l) => l.status === 'verified') ?? all[0];
      remembered = keep?.id ?? null;
      setIdState(remembered);
    } catch (e) {
      setError(errorMessage(e));
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);
  const setId = (next: string) => {
    remembered = next;
    setIdState(next);
  };
  return { listings, listing: listings?.find((l) => l.id === id) ?? null, id, setId, error, reload: load };
}

export function ToolHeader({ title, sub, right, back = true }: { title: string; sub: string; right?: ReactNode; back?: boolean }) {
  return (
    <View style={{ gap: 14 }}>
      <View style={[styles.headRow, !back && !right ? { display: 'none' } : null]}>
        {back ? (
        <PressableScale
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/business'))}
          accessibilityRole="button"
          accessibilityLabel="Back"
          style={styles.back}
        >
          <Ionicons name="chevron-back" size={19} color={C.ink} />
        </PressableScale>
        ) : <View />}
        {right}
      </View>
      <View style={{ gap: 2 }}>
        <T size={28} weight="700" style={{ letterSpacing: -0.8, lineHeight: 34 }}>
          {title}
        </T>
        <T size={14} color={C.muted} style={{ lineHeight: 20 }}>
          {sub}
        </T>
      </View>
    </View>
  );
}

/** Chips to switch between listings, shown only when there is more than one. */
export function ListingPicker({ listings, id, onPick }: { listings: Listing[] | null; id: string | null; onPick: (id: string) => void }) {
  if (!listings || listings.length < 2) return null;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingRight: 20 }}>
      {listings.map((l) => (
        <Chipish key={l.id} label={l.name} on={l.id === id} onPress={() => onPick(l.id)} />
      ))}
    </ScrollView>
  );
}

export function Chipish({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      style={[styles.chip, on ? styles.chipOn : null]}
    >
      <T size={13} weight="700" color={on ? C.white : C.ink} lines={1}>
        {label}
      </T>
    </Pressable>
  );
}

export function Switch({ on, onChange, label, danger }: { on: boolean; onChange: (v: boolean) => void; label: string; danger?: boolean }) {
  return (
    <Pressable
      onPress={() => onChange(!on)}
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: on }}
      hitSlop={8}
      style={[styles.switch, { backgroundColor: on ? (danger ? C.red : C.primary) : C.edge, alignItems: on ? 'flex-end' : 'flex-start' }]}
    >
      <View style={styles.knob} />
    </Pressable>
  );
}

/** A label with − value + buttons. */
export function StepRow({
  label,
  note,
  value,
  onDown,
  onUp,
  valueColor = C.ink,
  width = 56,
}: {
  label: string;
  note?: string;
  value: string;
  onDown: () => void;
  onUp: () => void;
  valueColor?: string;
  width?: number;
}) {
  return (
    <View style={styles.stepRow}>
      <View style={{ flex: 1 }}>
        <T size={14} weight="700">
          {label}
        </T>
        {note ? (
          <T size={12} color={C.faint}>
            {note}
          </T>
        ) : null}
      </View>
      <PressableScale onPress={onDown} haptic={false} accessibilityRole="button" accessibilityLabel={`${label}: less`} style={styles.stepBtn}>
        <Ionicons name="remove" size={18} color={C.ink} />
      </PressableScale>
      <T size={15} weight="700" color={valueColor} style={{ width, textAlign: 'center' }}>
        {value}
      </T>
      <PressableScale onPress={onUp} haptic={false} accessibilityRole="button" accessibilityLabel={`${label}: more`} style={styles.stepBtn}>
        <Ionicons name="add" size={18} color={C.ink} />
      </PressableScale>
    </View>
  );
}

export const box = { padding: 16, borderRadius: 14, backgroundColor: C.white, borderWidth: 1, borderColor: C.line, gap: 12 } as const;

const styles = StyleSheet.create({
  headRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  back: { width: 42, height: 42, borderRadius: 21, backgroundColor: C.white, borderWidth: 1, borderColor: C.line, alignItems: 'center', justifyContent: 'center' },
  chip: { height: 38, paddingHorizontal: 14, borderRadius: 19, borderWidth: 1.5, borderColor: C.edge, backgroundColor: C.white, justifyContent: 'center', maxWidth: 240 },
  chipOn: { backgroundColor: C.ink, borderColor: C.ink },
  switch: { width: 50, height: 30, padding: 3, borderRadius: 15, justifyContent: 'center' },
  knob: { width: 24, height: 24, borderRadius: 12, backgroundColor: C.white },
  stepRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingTop: 10, borderTopWidth: 1, borderTopColor: '#F1F5F9' },
  stepBtn: { width: 36, height: 36, borderRadius: 18, borderWidth: 1.5, borderColor: C.edge, backgroundColor: C.white, alignItems: 'center', justifyContent: 'center' },
});

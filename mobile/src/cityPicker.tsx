/** Pick the city a business is in, from the destinations Romoa has opened (or is opening soon). */
import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { TextInput, View } from 'react-native';

import { api, errorMessage } from './api';
import type { DestinationCard } from './types';
import { C, Chip, PressableScale, Skeleton, T } from './ui';

export function CityPicker({ value, onChange }: { value: string; onChange: (slug: string) => void }) {
  const [list, setList] = useState<DestinationCard[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [q, setQ] = useState('');

  useEffect(() => {
    let alive = true;
    api
      .destinations()
      .then((d) => {
        if (!alive) return;
        const sorted = [...d].sort((a, b) => a.name.localeCompare(b.name));
        setList(sorted);
        // One place open: pick it straight away.
        if (!value && sorted.length === 1) onChange(sorted[0].slug);
      })
      .catch((e) => alive && setError(errorMessage(e)));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    return (list ?? []).filter((d) => !s || d.name.toLowerCase().includes(s) || d.country.toLowerCase().includes(s));
  }, [list, q]);

  if (error) {
    return (
      <T size={13} color={C.red}>
        {error}
      </T>
    );
  }
  if (!list) return <Skeleton style={{ height: 40, borderRadius: 20 }} />;
  if (list.length === 0) {
    return (
      <View style={{ gap: 8, padding: 12, borderRadius: 14, backgroundColor: C.amberSoft }}>
        <T size={13} weight="700" color={C.amberInk}>
          Romoa isn't open in any city yet
        </T>
        <T size={12} color={C.amberInk}>
          Tell us where your business is and we'll let you know the day Romoa opens there.
        </T>
        <PressableScale onPress={() => router.push('/help' as never)} accessibilityRole="link">
          <T size={13} weight="700" color={C.primary}>
            Ask Romoa to open my city ›
          </T>
        </PressableScale>
      </View>
    );
  }
  return (
    <View style={{ gap: 8 }}>
      {list.length > 8 ? (
        <TextInput
          value={q}
          onChangeText={setQ}
          placeholder="Search cities"
          placeholderTextColor={C.slate}
          accessibilityLabel="Search cities"
          style={{ height: 44, borderRadius: 12, borderWidth: 1.5, borderColor: C.edge, paddingHorizontal: 12, fontSize: 15, color: C.ink }}
        />
      ) : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {shown.map((d) => (
          <Chip key={d.slug} label={`${d.name}, ${d.country}`} on={value === d.slug} tone="blue" onPress={() => onChange(d.slug)} />
        ))}
      </View>
      {shown.length === 0 ? (
        <T size={12} color={C.faint}>
          No open city matches "{q}".
        </T>
      ) : null}
    </View>
  );
}

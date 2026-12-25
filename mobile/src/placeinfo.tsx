// What a place tells travellers about itself: highlights, languages, hours, house rules.
// Shown on stay and service pages, and in the business's own preview.
import { StyleSheet, View } from 'react-native';

import { langName } from './translate';
import type { Amenity, HoursSlot, RuleKey, StayDetail } from './types';
import { C, T } from './ui';

export const AMENITIES: { key: Amenity; label: string }[] = [
  { key: 'wifi', label: 'Free Wi-Fi' },
  { key: 'pool', label: 'Pool' },
  { key: 'halal_breakfast', label: 'Halal breakfast' },
  { key: 'breakfast', label: 'Breakfast' },
  { key: 'airport', label: 'Airport pickup' },
  { key: 'beach', label: 'Beach access' },
  { key: 'parking', label: 'Parking' },
  { key: 'prayer', label: 'Prayer room' },
  { key: 'kids', label: 'Kids club' },
  { key: 'ac', label: 'Air conditioning' },
  { key: 'restaurant', label: 'Restaurant' },
  { key: 'spa', label: 'Spa' },
  { key: 'gym', label: 'Gym' },
  { key: 'kitchen', label: 'Kitchen' },
  { key: 'laundry', label: 'Laundry' },
  { key: 'garden', label: 'Garden' },
];
export const amenityLabel = (k: Amenity) => AMENITIES.find((a) => a.key === k)?.label ?? k;

export const LANGUAGES = ['en', 'sw', 'ar', 'fr', 'de', 'it', 'pt', 'ja', 'zh', 'hi'];

export const RULES: { key: RuleKey; label: string }[] = [
  { key: 'smoking', label: 'Smoking' },
  { key: 'parties', label: 'Parties' },
  { key: 'pets', label: 'Pets' },
];

export const hoursText = (open24: boolean | undefined, hours: HoursSlot[] | undefined) =>
  open24 !== false || !hours?.length ? 'Open 24 hours' : hours.map((h) => `${h.days} ${h.opens.slice(0, 5)}–${h.closes.slice(0, 5)}`).join(' · ');

type Info = Pick<StayDetail, 'amenities' | 'languages' | 'open_24h' | 'hours' | 'rules' | 'directions' | 'answer_hours' | 'kind'>;

/** Highlights, a small facts grid and house rules. Renders nothing a place hasn't filled in. */
export function PlaceInfo({ s }: { s: Info }) {
  const amenities = s.amenities ?? [];
  const langs = s.languages ?? [];
  const rules = RULES.filter((r) => s.rules && s.rules[r.key] !== undefined);
  const stay = ['hotel', 'guesthouse', 'lodge', 'villa', 'apartment'].includes(s.kind);
  const facts = [
    langs.length ? { label: 'Speaks', value: langs.map(langName).join(', ') } : null,
    s.answer_hours != null ? { label: 'Answers', value: `Within ${Math.max(1, Math.round(s.answer_hours))} h` } : null,
    { label: stay ? 'Reception' : 'Open', value: hoursText(s.open_24h, s.hours) },
  ].filter(Boolean) as { label: string; value: string }[];

  return (
    <View style={{ gap: 12 }}>
      {amenities.length ? (
        <View style={styles.wrap}>
          {amenities.map((a) => (
            <View key={a} style={styles.chip}>
              <T size={12} weight="700">
                {amenityLabel(a)}
              </T>
            </View>
          ))}
        </View>
      ) : null}
      <View style={styles.grid}>
        {facts.map((f) => (
          <View key={f.label} style={styles.fact}>
            <T size={11} weight="700" color={C.faint}>
              {f.label}
            </T>
            <T size={13} weight="700">
              {f.value}
            </T>
          </View>
        ))}
      </View>
      {rules.length || s.directions ? (
        <View style={styles.box}>
          {rules.length ? (
            <>
              <T size={13} weight="700">
                House rules
              </T>
              <T size={13} color={C.body}>
                {rules.map((r) => `${r.label}: ${s.rules?.[r.key] ? 'allowed' : 'no'}`).join(' · ')}
              </T>
            </>
          ) : null}
          {s.directions ? (
            <T size={13} color={C.body}>
              📍 {s.directions}
            </T>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 12, backgroundColor: C.bg },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  fact: { width: '48%', flexGrow: 1, padding: 10, borderRadius: 14, backgroundColor: '#F8FAFC', gap: 2 },
  box: { padding: 12, borderRadius: 16, backgroundColor: '#F8FAFC', gap: 4 },
});

import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { api, errorMessage } from '../../src/api';
import { addDays, dayName, isoDate, monthName } from '../../src/format';
import { dateRange, gradientFor } from '../../src/kit';
import { useTrips } from '../../src/trips';
import { C, FadeIn, PressableScale, Segmented, Stepper, T, haptic, smooth, useToast } from '../../src/ui';
import { useAsync } from '../../src/useAsync';

const DAYS_AHEAD = 180;

export default function NewTrip() {
  const { dest } = useLocalSearchParams<{ dest?: string }>();
  const { apply } = useTrips();
  const toast = useToast();
  const insets = useSafeAreaInsets();
  const places = useAsync(() => api.destinations(), []);

  const today = useMemo(() => addDays(new Date(), 0), []);
  const [slug, setSlug] = useState<string | null>(dest ?? null);
  const [mode, setMode] = useState<'dates' | 'idea'>('dates');
  const [start, setStart] = useState(() => addDays(today, 14));
  const [nights, setNights] = useState(3);
  const [ideaDays, setIdeaDays] = useState(4);
  const [adults, setAdults] = useState(2);
  const [kids, setKids] = useState(0);
  const [busy, setBusy] = useState(false);

  const chosen = places.data?.find((d) => d.slug === slug);
  const end = addDays(start, nights);

  const create = async () => {
    if (!slug) return;
    setBusy(true);
    try {
      const t = await api.createTrip(
        mode === 'dates'
          ? { destination_slug: slug, start_date: isoDate(start), end_date: isoDate(end), adults, kids }
          : { destination_slug: slug, day_count: ideaDays, adults, kids },
      );
      apply(t);
      haptic.success();
      toast(`Trip to ${t.destination.name} added. Plan your days here.`);
      if (router.canGoBack()) router.back();
      router.navigate('/profile');
    } catch (e) {
      toast(errorMessage(e), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: C.page }}>
      <ScrollView contentContainerStyle={{ padding: 20, paddingTop: insets.top + 12, paddingBottom: insets.bottom + 120, gap: 22 }} showsVerticalScrollIndicator={false}>
        <FadeIn style={styles.between}>
          <T size={26} weight="700" style={{ letterSpacing: -0.7 }}>
            Plan a trip
          </T>
          <PressableScale onPress={() => router.back()} accessibilityLabel="Close" style={styles.close}>
            <Ionicons name="close" size={20} color={C.ink} />
          </PressableScale>
        </FadeIn>

        <FadeIn index={1} style={{ gap: 10 }}>
          <T size={15} weight="700">
            Where to?
          </T>
          <View style={styles.grid}>
            {(places.data ?? []).map((d, i) => {
              const on = d.slug === slug;
              return (
                <PressableScale
                  key={d.slug}
                  outerStyle={{ width: '48.5%' }}
                  haptic="select"
                  onPress={() => {
                    smooth(200);
                    setSlug(d.slug);
                  }}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: on }}
                  style={[styles.place, on ? styles.placeOn : null]}
                >
                  <LinearGradient colors={gradientFor(d.slug, i)} start={{ x: 0.2, y: 0 }} end={{ x: 0.8, y: 1 }} style={styles.placeArt}>
                    {on ? (
                      <View style={styles.check}>
                        <Ionicons name="checkmark" size={14} color={C.primary} />
                      </View>
                    ) : null}
                  </LinearGradient>
                  <View style={{ padding: 10 }}>
                    <T size={15} weight="700">
                      {d.name}
                    </T>
                    <T size={12} color={C.muted}>
                      {d.country}
                    </T>
                  </View>
                </PressableScale>
              );
            })}
          </View>
        </FadeIn>

        <FadeIn index={2} style={{ gap: 12 }}>
          <T size={15} weight="700">
            When?
          </T>
          <Segmented
            options={[
              { key: 'dates', label: 'I know my dates', icon: 'calendar-outline' },
              { key: 'idea', label: 'Just an idea', icon: 'bulb-outline' },
            ]}
            value={mode}
            onChange={(k) => {
              smooth();
              setMode(k);
            }}
          />
          {mode === 'dates' ? (
            <View style={{ gap: 12 }}>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -20 }} contentContainerStyle={{ paddingHorizontal: 20, gap: 8 }}>
                {Array.from({ length: DAYS_AHEAD }, (_, i) => addDays(today, i)).map((d) => {
                  const on = isoDate(d) === isoDate(start);
                  return (
                    <PressableScale
                      key={isoDate(d)}
                      haptic="select"
                      onPress={() => setStart(d)}
                      accessibilityLabel={`Arrive ${dayName(d)} ${d.getDate()} ${monthName(d)}`}
                      accessibilityState={{ selected: on }}
                      style={[styles.day, on ? styles.dayOn : null]}
                    >
                      <T size={12} color={on ? C.white : C.muted}>
                        {dayName(d)}
                      </T>
                      <T size={18} weight="700" color={on ? C.white : C.ink}>
                        {d.getDate()}
                      </T>
                      <T size={12} color={on ? C.white : C.muted}>
                        {monthName(d)}
                      </T>
                    </PressableScale>
                  );
                })}
              </ScrollView>
              <View style={styles.row}>
                <View>
                  <T weight="700">Nights</T>
                  <T size={13} color={C.muted}>
                    {dateRange(isoDate(start), isoDate(end))}
                  </T>
                </View>
                <Stepper label="nights" value={nights} min={1} max={30} onChange={setNights} />
              </View>
            </View>
          ) : (
            <View style={styles.row}>
              <View>
                <T weight="700">Days</T>
                <T size={13} color={C.muted}>
                  Add dates later
                </T>
              </View>
              <Stepper label="days" value={ideaDays} min={1} max={14} onChange={setIdeaDays} />
            </View>
          )}
        </FadeIn>

        <FadeIn index={3} style={{ gap: 10 }}>
          <T size={15} weight="700">
            Who’s going?
          </T>
          <View style={styles.row}>
            <T weight="700">Adults</T>
            <Stepper label="adults" value={adults} min={1} max={20} onChange={setAdults} />
          </View>
          <View style={styles.row}>
            <T weight="700">Kids</T>
            <Stepper label="kids" value={kids} min={0} max={20} onChange={setKids} />
          </View>
        </FadeIn>
      </ScrollView>

      <View style={[styles.bottom, { paddingBottom: insets.bottom + 12 }]}>
        <PressableScale haptic="firm" onPress={create} disabled={!slug || busy} style={styles.primary}>
          <T size={16} weight="700" color={C.white}>
            {busy ? 'Adding…' : chosen ? `Plan ${chosen.name}` : 'Choose a place'}
          </T>
        </PressableScale>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  close: { width: 40, height: 40, borderRadius: 20, backgroundColor: C.white, borderWidth: 1, borderColor: C.line, alignItems: 'center', justifyContent: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 10 },
  place: { borderRadius: 18, backgroundColor: C.white, borderWidth: 2, borderColor: C.line, overflow: 'hidden' },
  placeOn: { borderColor: C.primary },
  placeArt: { height: 70, alignItems: 'flex-end', padding: 8 },
  check: { width: 24, height: 24, borderRadius: 12, backgroundColor: C.white, alignItems: 'center', justifyContent: 'center' },
  day: { width: 58, paddingVertical: 10, borderRadius: 16, borderWidth: 1, borderColor: C.line, alignItems: 'center', backgroundColor: C.white },
  dayOn: { backgroundColor: C.primary, borderColor: C.primary },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 12, borderRadius: 16, backgroundColor: C.white, borderWidth: 1, borderColor: C.line },
  bottom: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 20, paddingTop: 12, backgroundColor: 'rgba(245,249,255,0.96)', borderTopWidth: 1, borderTopColor: C.line },
  primary: { height: 56, borderRadius: 18, backgroundColor: C.primary, alignItems: 'center', justifyContent: 'center' },
});

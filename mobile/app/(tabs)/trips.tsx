import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useRef } from 'react';
import { StyleSheet, View } from 'react-native';

import { api } from '../../src/api';
import { useAuth } from '../../src/auth';
import { STATUS, isoDate, money, shortDate } from '../../src/format';
import type { Booking } from '../../src/types';
import { Button, C, Empty, ErrorState, FadeIn, H1, H3, Loading, PressableScale, Scene, Screen, T, shadow } from '../../src/ui';
import { useAsync } from '../../src/useAsync';

function TripCard({ b, index }: { b: Booking; index: number }) {
  const s = STATUS[b.status];
  return (
    <FadeIn index={index}>
      <PressableScale onPress={() => router.push(`/booking/${b.id}`)} style={[styles.card, shadow]} accessibilityLabel={`${b.business_name}, ${s.label}`}>
        <Scene seed={b.business_name} style={styles.pic} />
        <View style={{ flex: 1, gap: 3 }}>
          <T size={17} weight="700" lines={1}>
            {b.business_name}
          </T>
          <T size={13} color={C.muted}>
            {shortDate(b.check_in)} → {shortDate(b.check_out)}
          </T>
          <View style={styles.bottom}>
            <View style={[styles.badge, { backgroundColor: s.bg }]}>
              <T size={12} weight="700" color={s.fg}>
                {s.label}
              </T>
            </View>
            <T weight="600">{money(b.total_cents, b.currency)}</T>
          </View>
        </View>
      </PressableScale>
    </FadeIn>
  );
}

export default function Trips() {
  const { user } = useAuth();
  const trips = useAsync(() => (user ? api.bookings() : Promise.resolve([] as Booking[])), [user?.id]);

  // Come back to fresh data after booking, paying or cancelling (the first visit already loads).
  const firstFocus = useRef(true);
  useFocusEffect(
    useCallback(() => {
      if (firstFocus.current) {
        firstFocus.current = false;
        return;
      }
      if (user) trips.reload(true);
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [user?.id]),
  );

  const { upcoming, past } = useMemo(() => {
    const today = isoDate(new Date());
    const all = trips.data ?? [];
    const live = (b: Booking) => ['pending_payment', 'held', 'checked_in'].includes(b.status) && b.check_out >= today;
    return {
      upcoming: all.filter(live).sort((a, b) => a.check_in.localeCompare(b.check_in)),
      past: all.filter((b) => !live(b)),
    };
  }, [trips.data]);

  if (!user) {
    return (
      <Screen>
        <View style={styles.pad}>
          <H1>Trips</H1>
        </View>
        <Empty
          icon="briefcase-outline"
          title="Your trips live here"
          body="Sign in to book stays and see every booking, receipt and refund in one place."
          action={<Button title="Sign in" onPress={() => router.push('/log-in')} style={{ paddingHorizontal: 40 }} />}
        />
      </Screen>
    );
  }

  return (
    <Screen refreshing={trips.refreshing} onRefresh={() => trips.reload(true)}>
      <View style={styles.pad}>
        <FadeIn>
          <H1>Trips</H1>
        </FadeIn>
        {trips.loading ? (
          <Loading />
        ) : trips.error ? (
          <ErrorState message={trips.error.message} onRetry={() => trips.reload()} />
        ) : upcoming.length + past.length === 0 ? (
          <Empty
            icon="airplane-outline"
            title="No trips yet"
            body="When you book a stay it shows up here, with your payment safely held until you arrive."
            action={<Button title="Explore places" icon="compass" onPress={() => router.push('/explore')} style={{ paddingHorizontal: 28 }} />}
          />
        ) : (
          <>
            {upcoming.length ? (
              <View style={styles.section}>
                <View style={styles.head}>
                  <Ionicons name="calendar" size={18} color={C.blue} />
                  <H3>Upcoming</H3>
                </View>
                {upcoming.map((b, i) => (
                  <TripCard key={b.id} b={b} index={i + 1} />
                ))}
              </View>
            ) : null}
            {past.length ? (
              <View style={styles.section}>
                <H3>Past and cancelled</H3>
                {past.map((b, i) => (
                  <TripCard key={b.id} b={b} index={upcoming.length + i + 1} />
                ))}
              </View>
            ) : null}
          </>
        )}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  pad: { paddingHorizontal: 20, gap: 18 },
  section: { gap: 12 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  card: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 12, borderRadius: 20, backgroundColor: C.white },
  pic: { width: 76, height: 76, borderRadius: 16 },
  bottom: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 2 },
  badge: { paddingHorizontal: 10, height: 24, borderRadius: 999, justifyContent: 'center' },
});

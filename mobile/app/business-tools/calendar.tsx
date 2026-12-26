import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { api, errorMessage } from '../../src/api';
import { ListingPicker, StepRow, ToolHeader, box, useListing, Chipish } from '../../src/toolsKit';
import { NEED_LABEL, cash, shortDates } from '../../src/business';
import type { CalendarData, CalendarDay } from '../../src/types';
import { ErrorState, FadeIn, PressableScale, Screen, Skeleton, T, haptic, useToast } from '../../src/ui';
import { H as C } from '../../src/host';

const WEEK = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
const monthKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
const addMonths = (key: string, n: number) => {
  const [y, m] = key.split('-').map(Number);
  return monthKey(new Date(y, m - 1 + n, 1));
};
const monthName = (key: string) => {
  const [y, m] = key.split('-').map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
};
const mmdd = (s: string) => {
  const [m, d] = s.split('-').map(Number);
  return new Date(2026, m - 1, d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
};

export default function BizCalendar() {
  const toast = useToast();
  const { listings, id, setId, error: listError } = useListing();
  const thisMonth = monthKey(new Date());
  const [month, setMonth] = useState(thisMonth);
  const [room, setRoom] = useState<string | null>(null);
  const [data, setData] = useState<CalendarData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pick, setPick] = useState<CalendarDay | null>(null);

  const load = useCallback(async () => {
    if (!id) return;
    setError(null);
    try {
      const d = await api.biz.calendar(id, room, month);
      setData(d);
      if (!room && d.room_id) setRoom(d.room_id);
    } catch (e) {
      setError(errorMessage(e));
    }
  }, [id, room, month]);
  useEffect(() => {
    load();
  }, [load]);

  const toggle = async (d: CalendarDay) => {
    if (d.state === 'booked') {
      setPick((p) => (p?.booking_id === d.booking_id ? null : d));
      return;
    }
    if (!data?.room_id || (d.state !== 'empty' && d.state !== 'closed')) return;
    const closing = d.state === 'empty';
    setData((x) => (x ? { ...x, days: x.days.map((y) => (y.day === d.day ? { ...y, state: closing ? 'closed' : 'empty' } : y)) } : x));
    try {
      await api.biz.setRoomClosed(data.room_id, d.day, closing);
      load();
    } catch (e) {
      toast(errorMessage(e), 'error');
      load();
    }
  };

  const roomRow = data?.rooms.find((r) => r.id === data.room_id);
  const setBase = async (delta: number) => {
    if (!id || !roomRow) return;
    try {
      await api.biz.updateRoom(id, roomRow.id, { price_cents: Math.max(100, roomRow.price_cents + delta) });
      load();
    } catch (e) {
      toast(errorMessage(e), 'error');
    }
  };
  const setPct = async (key: 'weekend_pct' | 'season_pct', delta: number) => {
    if (!id || !data) return;
    const p = { ...data.pricing, [key]: Math.max(0, Math.min(100, data.pricing[key] + delta)) };
    setData({ ...data, pricing: p });
    try {
      await api.biz.setPricing(id, p);
      load();
    } catch (e) {
      toast(errorMessage(e), 'error');
    }
  };

  const lead = data?.days.length ? (new Date(`${data.days[0].day}T00:00:00`).getDay() + 6) % 7 : 0;
  const today = new Date().toISOString().slice(0, 10);
  const err = listError || error;

  return (
    <Screen bottomSpace={60}>
      <View style={styles.pad}>
        <ToolHeader title="Calendar" sub="Tap an empty night to close it. Tap it again to open it." />
        <ListingPicker
          listings={listings}
          id={id}
          onPick={(x) => {
            setId(x);
            setRoom(null);
            setData(null);
          }}
        />
        {err ? (
          <ErrorState message={err} onRetry={load} />
        ) : !data ? (
          <Skeleton style={{ height: 420 }} />
        ) : data.rooms.length === 0 ? (
          <View style={box}>
            <T weight="700">Add a room first</T>
            <T size={13} color={C.muted}>
              The calendar shows each room. Add rooms in Listings.
            </T>
          </View>
        ) : (
          <>
            <View style={styles.wrap}>
              {data.rooms.map((r) => (
                <Chipish
                  key={r.id}
                  label={r.name}
                  on={r.id === data.room_id}
                  onPress={() => {
                    haptic.select();
                    setPick(null);
                    setRoom(r.id);
                  }}
                />
              ))}
            </View>

            <FadeIn style={box}>
              <View style={styles.monthRow}>
                <PressableScale
                  onPress={() => setMonth(addMonths(month, -1))}
                  disabled={month <= thisMonth}
                  haptic={false}
                  accessibilityLabel="Previous month"
                  style={[styles.navBtn, month <= thisMonth && { opacity: 0.35 }]}
                >
                  <T size={18}>‹</T>
                </PressableScale>
                <T size={17} weight="700">
                  {monthName(month)}
                </T>
                <PressableScale
                  onPress={() => setMonth(addMonths(month, 1))}
                  disabled={month >= addMonths(thisMonth, 12)}
                  haptic={false}
                  accessibilityLabel="Next month"
                  style={styles.navBtn}
                >
                  <T size={18}>›</T>
                </PressableScale>
              </View>
              <View style={styles.grid}>
                {WEEK.map((w, i) => (
                  <T key={`w${i}`} size={11} weight="700" color={C.faint} style={styles.weekday}>
                    {w}
                  </T>
                ))}
                {Array.from({ length: lead }).map((_, i) => (
                  <View key={`e${i}`} style={styles.cellSlot} />
                ))}
                {data.days.map((d) => (
                  <View key={d.day} style={styles.cellSlot}>
                    <DayCell d={d} today={d.day === today} picked={!!pick && pick.booking_id === d.booking_id} currency={data.currency} onPress={() => toggle(d)} />
                  </View>
                ))}
              </View>
              <View style={styles.legend}>
                <Legend color={C.primary} label="Booked" />
                <Legend color="#E2E8F0" label="Closed" border />
                <Legend color={C.white} label="Empty · price a night" border />
              </View>
            </FadeIn>

            <View style={styles.stats}>
              {[
                [data.booked, 'nights booked', C.primary],
                [data.empty, 'empty nights', C.green],
                [data.closed, 'closed', C.muted],
              ].map(([v, l, c]) => (
                <View key={l as string} style={styles.stat}>
                  <T size={22} weight="700" color={c as string}>
                    {v as number}
                  </T>
                  <T size={12} color={C.muted}>
                    {l as string}
                  </T>
                </View>
              ))}
            </View>

            {pick ? (
              <FadeIn style={[box, styles.pick]}>
                <View style={styles.avatar}>
                  <T weight="700" color={C.white}>
                    {pick.guest_name.slice(0, 1)}
                  </T>
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <T weight="700">{pick.guest_name}</T>
                  <T size={13} color={C.muted}>
                    {roomRow?.name} · {pick.check_in && pick.check_out ? shortDates(pick.check_in, pick.check_out) : ''} · {pick.nights} nights
                  </T>
                  {pick.needs.length ? (
                    <T size={12} weight="700" color={C.amberInk}>
                      {pick.needs.map((n) => NEED_LABEL[n]).join(' · ')}
                    </T>
                  ) : null}
                </View>
                <PressableScale onPress={() => router.navigate('/business/bookings')} accessibilityRole="link">
                  <T size={13} weight="700" color={C.primary}>
                    Open ›
                  </T>
                </PressableScale>
              </FadeIn>
            ) : null}

            {roomRow ? (
              <View style={box}>
                <T weight="700">Prices for {roomRow.name}</T>
                <StepRow
                  label="Weekdays"
                  note="Sunday to Thursday nights"
                  value={cash(roomRow.price_cents, data.currency)}
                  onDown={() => setBase(-500)}
                  onUp={() => setBase(500)}
                  width={72}
                />
                <StepRow
                  label={`Weekends · +${data.pricing.weekend_pct}%`}
                  note={`Friday and Saturday · ${cash(Math.round(roomRow.price_cents * (1 + data.pricing.weekend_pct / 100)), data.currency)}`}
                  value={`+${data.pricing.weekend_pct}%`}
                  onDown={() => setPct('weekend_pct', -5)}
                  onUp={() => setPct('weekend_pct', 5)}
                />
                <StepRow
                  label={`Busy season · +${data.pricing.season_pct}%`}
                  note={`${mmdd(data.pricing.season_from)} – ${mmdd(data.pricing.season_to)} · ${cash(Math.round(roomRow.price_cents * (1 + data.pricing.season_pct / 100)), data.currency)}`}
                  value={`+${data.pricing.season_pct}%`}
                  onDown={() => setPct('season_pct', -5)}
                  onUp={() => setPct('season_pct', 5)}
                />
                <T size={12} color={C.faint}>
                  Weekend and season prices apply to every room. Bookings already made keep their price.
                </T>
              </View>
            ) : null}

            {data.empty >= 3 ? (
              <PressableScale onPress={() => router.push('/business-tools/deals')} style={styles.tip} accessibilityRole="link">
                <Ionicons name="pricetag-outline" size={20} color={C.primary} />
                <View style={{ flex: 1 }}>
                  <T size={14} weight="700" color={C.amberInk}>
                    {data.empty} empty nights left in {monthName(month).split(' ')[0]}
                  </T>
                  <T size={13} color={C.amberInk}>
                    Add a last-minute deal to fill them ›
                  </T>
                </View>
              </PressableScale>
            ) : null}
          </>
        )}
      </View>
    </Screen>
  );
}

function DayCell({ d, today, picked, currency, onPress }: { d: CalendarDay; today: boolean; picked: boolean; currency: string; onPress: () => void }) {
  const n = Number(d.day.slice(8));
  const look = {
    booked: { bg: C.primary, ink: C.white, sub: d.first ? d.guest_name.split(' ')[0] : '•', subInk: '#DBEAFE' },
    closed: { bg: '#E2E8F0', ink: C.muted, sub: 'Closed', subInk: C.muted },
    place_closed: { bg: '#E2E8F0', ink: C.muted, sub: 'Closed', subInk: C.muted },
    full: { bg: C.redSoft, ink: C.redDark, sub: 'Full', subInk: C.redDark },
    empty: { bg: C.white, ink: C.ink, sub: cash(d.price_cents, currency), subInk: C.green },
    past: { bg: C.white, ink: C.slate, sub: '', subInk: C.slate },
  }[d.state];
  const label = {
    booked: `booked by ${d.guest_name}`,
    closed: 'closed by you. Tap to open',
    place_closed: 'the whole place is closed',
    full: 'marked fully booked',
    empty: `empty, ${cash(d.price_cents, currency)}. Tap to close`,
    past: 'past',
  }[d.state];
  return (
    <Pressable
      onPress={onPress}
      disabled={d.state === 'past' || d.state === 'place_closed' || d.state === 'full'}
      accessibilityRole="button"
      accessibilityLabel={`${n}: ${label}`}
      style={[
        styles.cell,
        { backgroundColor: look.bg, opacity: d.state === 'past' ? 0.5 : 1 },
        d.state === 'empty' || d.state === 'past' ? styles.cellLine : null,
        today ? styles.cellToday : null,
        picked ? styles.cellPicked : null,
      ]}
    >
      <T size={13} weight="700" color={look.ink}>
        {n}
      </T>
      <T size={9} weight="700" color={look.subInk} lines={1}>
        {look.sub}
      </T>
    </Pressable>
  );
}

function Legend({ color, label, border }: { color: string; label: string; border?: boolean }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <View style={{ width: 12, height: 12, borderRadius: 4, backgroundColor: color, borderWidth: border ? 1 : 0, borderColor: C.edge }} />
      <T size={12} color={C.muted}>
        {label}
      </T>
    </View>
  );
}

const styles = StyleSheet.create({
  pad: { paddingHorizontal: 20, gap: 16 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  monthRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  navBtn: { width: 38, height: 38, borderRadius: 19, borderWidth: 1, borderColor: C.line, alignItems: 'center', justifyContent: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  weekday: { width: `${100 / 7}%`, textAlign: 'center', marginBottom: 4 },
  cellSlot: { width: `${100 / 7}%`, padding: 2 },
  cell: { height: 50, borderRadius: 10, alignItems: 'center', justifyContent: 'space-between', paddingVertical: 4 },
  cellLine: { borderWidth: 1, borderColor: C.line },
  cellToday: { borderWidth: 2, borderColor: C.primary },
  cellPicked: { borderWidth: 2, borderColor: C.ink },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  stats: { flexDirection: 'row', gap: 8 },
  stat: { flex: 1, padding: 12, borderRadius: 18, backgroundColor: C.white, borderWidth: 1, borderColor: C.line, gap: 2 },
  pick: { flexDirection: 'row', alignItems: 'center' },
  avatar: { width: 44, height: 44, borderRadius: 22, backgroundColor: C.primary, alignItems: 'center', justifyContent: 'center' },
  tip: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, borderRadius: 22, backgroundColor: C.amberSoft },
});

import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { api, errorMessage } from '../../src/api';
import { useAuth } from '../../src/auth';
import { KIND, POLICY, money, needInfo } from '../../src/format';
import { SERVICE, Stars, TRAVELLER, dateRange, km, serviceMeta, shadowSoft } from '../../src/kit';
import { dayTitle, defaultTime } from '../../src/plan';
import { tripLabel, useTrips } from '../../src/trips';
import type { BusinessKind, Reviews, ServiceCard, StayCard } from '../../src/types';
import { C, Chip, ErrorState, FadeIn, PressableScale, Skeleton, T, haptic, smooth, useToast } from '../../src/ui';
import { useAsync } from '../../src/useAsync';

const NEED_SHORT: Record<string, string> = { kids: 'Kids', halal: 'Halal', stepfree: 'Step-free', solo: 'Solo', quiet: 'Quiet', vegan: 'Vegan', gluten: 'Gluten-free', pets: 'Pets', photo: 'Photos' };

function nightsOf(a: string | null, b: string | null): number {
  if (!a || !b) return 0;
  return Math.max(1, Math.round((new Date(b).getTime() - new Date(a).getTime()) / 86_400_000));
}

function StayBookCard({ s, nights, bookedId }: { s: StayCard; nights: number; bookedId?: string }) {
  const facts = s.needs_supported.slice(0, 3).map((n) => needInfo(n).label.replace('Travelling with kids', 'Family rooms').replace(' food', ''));
  return (
    <View style={[styles.stay, bookedId ? styles.stayBooked : null, shadowSoft]}>
      <PressableScale onPress={() => router.push(`/stay/${s.id}`)} scaleTo={0.98} style={{ flexDirection: 'row', gap: 12 }}>
        <View style={[styles.stayTile, { backgroundColor: ['#DBEAFE', '#FEF3C7', '#CCFBF1', '#FCE7F3'][[...s.name].reduce((a, c) => a + c.charCodeAt(0), 0) % 4] }]} />
        <View style={{ flex: 1, gap: 3 }}>
          <View style={styles.between}>
            <T size={15} weight="700" lines={1} style={{ flex: 1 }}>
              {s.name}
            </T>
            {s.fit != null ? (
              <T size={13} weight="800" color={C.primary}>
                {s.fit} fit
              </T>
            ) : null}
          </View>
          <T size={12} color={C.muted} lines={1}>
            {[s.address, s.rating != null ? `${s.rating} · ${s.review_count} reviews` : 'New'].join(' · ')}
          </T>
          {facts.length ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 8 }}>
              {facts.map((f) => (
                <View key={f} style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
                  <Ionicons name="checkmark" size={12} color={C.green} />
                  <T size={12} weight="600" color={C.green}>
                    {f}
                  </T>
                </View>
              ))}
            </View>
          ) : null}
          <T size={13} color={C.muted}>
            <T size={15} weight="700">
              {money(s.from_price_cents, s.currency)}
            </T>{' '}
            / night{nights ? ` · ${money(s.from_price_cents * nights, s.currency)} total` : ''}
          </T>
        </View>
      </PressableScale>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <PressableScale outerStyle={{ flex: 1 }} onPress={() => router.push(`/stay/${s.id}`)} style={styles.ghost}>
          <T size={14} weight="700">
            Details & reviews
          </T>
        </PressableScale>
        <PressableScale
          outerStyle={{ flex: 1 }}
          haptic="firm"
          onPress={() => (bookedId ? router.push(`/booking/${bookedId}`) : router.push({ pathname: '/stay/[id]', params: { id: s.id, book: '1' } }))}
          style={[styles.solid, bookedId ? { backgroundColor: '#DCFCE7' } : null]}
        >
          <T size={14} weight="700" color={bookedId ? '#14532D' : C.white}>
            {bookedId ? 'In your plan' : 'Book this stay'}
          </T>
        </PressableScale>
      </View>
    </View>
  );
}

function ServiceRow({
  v,
  open,
  onToggle,
  addedDay,
  day,
  onAdd,
  adding,
  hasTrip,
}: {
  v: ServiceCard;
  open: boolean;
  onToggle: () => void;
  addedDay: number | null;
  day: number;
  onAdd: () => void;
  adding: boolean;
  hasTrip: boolean;
}) {
  const m = serviceMeta(v.kind);
  const reviews = useAsync<Reviews | null>(() => (open ? api.reviews(v.id, 'service') : Promise.resolve(null)), [open, v.id]);
  const added = addedDay !== null;
  return (
    <View style={[styles.svc, open ? { borderColor: '#93C5FD' } : null]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12 }}>
        <PressableScale
          outerStyle={{ flex: 1 }}
          scaleTo={0.98}
          haptic="select"
          onPress={onToggle}
          accessibilityState={{ expanded: open }}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}
        >
          <View style={[styles.svcIcon, { backgroundColor: m.color }]}>
            <Ionicons name={m.icon} size={20} color={C.white} />
          </View>
          <View style={{ flex: 1, gap: 1 }}>
            <T size={14} weight="700" lines={1}>
              {v.name}
            </T>
            <T size={12} color={C.muted} lines={1}>
              {v.tagline || KIND[v.kind]}
            </T>
            <T size={12} weight="700" lines={1}>
              {[money(v.from_price_cents, v.currency), v.rating != null ? `${v.rating} rating` : null, v.distance_km != null ? km(v.distance_km) : null].filter(Boolean).join(' · ')}
            </T>
          </View>
        </PressableScale>
        <PressableScale
          haptic="firm"
          onPress={onAdd}
          disabled={adding}
          accessibilityLabel={added ? `In your plan on day ${(addedDay ?? 0) + 1}` : hasTrip ? `Add to day ${day + 1}` : 'Add to a trip'}
          style={[styles.add, added ? { backgroundColor: '#DCFCE7' } : null]}
        >
          <T size={13} weight="700" color={added ? '#14532D' : C.primary}>
            {adding ? '…' : added ? `Added · Day ${(addedDay ?? 0) + 1}` : hasTrip ? `+ Day ${day + 1}` : '+ Plan'}
          </T>
        </PressableScale>
      </View>
      {open ? (
        <View style={{ paddingHorizontal: 12, paddingBottom: 12, gap: 10 }}>
          <T size={13} color="#334155" style={{ lineHeight: 19 }}>
            {v.about}
          </T>
          <View style={{ flexDirection: 'row', gap: 6 }}>
            {[
              ['Provider', v.name],
              ['Length', v.duration_label || '—'],
              ['Cancel', POLICY[v.cancellation].replace('Free cancellation up to ', 'Free ').replace(' before check-in', '')],
            ].map(([l, val]) => (
              <View key={l} style={styles.fact}>
                <T size={11} weight="600" color={C.faint}>
                  {l}
                </T>
                <T size={12} weight="700" lines={2}>
                  {val}
                </T>
              </View>
            ))}
          </View>
          <T size={13} weight="700">
            Reviews & comments · {v.review_count}
          </T>
          {reviews.loading ? <Skeleton style={{ height: 56 }} /> : null}
          {(reviews.data?.items ?? []).slice(0, 2).map((r) => (
            <View key={r.id} style={styles.review}>
              <View style={styles.between}>
                <T size={12} weight="700">
                  {r.author_name}
                  {r.traveller_type ? ` · ${TRAVELLER[r.traveller_type as keyof typeof TRAVELLER]}` : ''}
                </T>
                <Stars rating={r.rating} />
              </View>
              <T size={13} color="#334155">
                {r.body}
              </T>
            </View>
          ))}
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <PressableScale
              outerStyle={{ flex: 1 }}
              onPress={() => router.navigate({ pathname: '/map', params: { dest: v.destination_slug ?? '', focus: `service:${v.id}` } })}
              style={[styles.ghost, { backgroundColor: C.soft, borderColor: C.soft }]}
            >
              <Ionicons name="map-outline" size={15} color={C.primary} />
              <T size={14} weight="700" color={C.primary}>
                See on map
              </T>
            </PressableScale>
            <PressableScale outerStyle={{ flex: 1 }} onPress={() => router.push(`/service/${v.id}`)} style={styles.ghost}>
              <T size={14} weight="700">
                Full details
              </T>
            </PressableScale>
          </View>
        </View>
      ) : null}
    </View>
  );
}

export default function Book() {
  const params = useLocalSearchParams<{ dest?: string; focus?: string; cat?: string }>();
  const { user } = useAuth();
  const { trips, current, choose, ready, refresh, run } = useTrips();
  const toast = useToast();
  const insets = useSafeAreaInsets();
  const scroller = useRef<ScrollView>(null);
  const servicesY = useRef(0);

  const places = useAsync(() => api.destinations(), [user?.id]);
  const [slug, setSlug] = useState<string | null>(params.dest || null);
  const [svcCat, setSvcCat] = useState<BusinessKind | 'all'>((params.cat as BusinessKind) || 'all');
  const [day, setDay] = useState(0);
  const [openId, setOpenId] = useState<string | null>(null);
  const [adding, setAdding] = useState<string | null>(null);

  useEffect(() => {
    if (params.dest) setSlug(params.dest);
  }, [params.dest]);
  useEffect(() => {
    if (params.cat) setSvcCat(params.cat as BusinessKind);
  }, [params.cat]);

  // Follow your trip: its destination, unless another one was asked for.
  const trip = current && (!slug || current.destination.slug === slug) ? current : null;
  const otherTrip = !trip && slug ? trips.find((t) => t.destination.slug === slug) : undefined;
  const where = slug ?? current?.destination.slug ?? places.data?.[0]?.slug ?? null;
  const dest = places.data?.find((d) => d.slug === where);

  useEffect(() => {
    if (otherTrip) choose(otherTrip.id);
  }, [otherTrip?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (trip && day >= trip.day_count) setDay(0);
  }, [trip?.id, trip?.day_count, day]); // eslint-disable-line react-hooks/exhaustive-deps

  const data = useAsync(
    async () => {
      if (!where) return null;
      const [stays, services] = await Promise.all([api.stays(where), api.services(where)]);
      return { stays, services };
    },
    [where, user?.needs.join(',')],
  );

  // Jump to services when asked ("Services" on Home).
  const wantServices = useRef(params.focus === 'services');
  useEffect(() => {
    if (params.focus === 'services') wantServices.current = true;
  }, [params.focus, params.dest, params.cat]);
  useEffect(() => {
    if (!wantServices.current || !data.data || servicesY.current === 0) return;
    wantServices.current = false;
    setTimeout(() => scroller.current?.scrollTo({ y: servicesY.current - 12, animated: true }), 250);
  });

  const cats = useMemo(() => {
    const kinds = new Set((data.data?.services ?? []).map((s) => s.kind));
    return [{ key: 'all' as const, label: 'All' }, ...(Object.keys(SERVICE) as BusinessKind[]).filter((k) => kinds.has(k)).map((k) => ({ key: k, label: serviceMeta(k).plural }))];
  }, [data.data?.services]);
  const services = (data.data?.services ?? []).filter((s) => svcCat === 'all' || s.kind === svcCat);

  const nights = trip ? nightsOf(trip.start_date, trip.end_date) : 0;
  const bookedBy = new Map((trip?.bookings ?? []).filter((b) => !['cancelled', 'refunded', 'expired'].includes(b.status)).map((b) => [b.business_id, b.id]));
  const addedDay = (id: string) => {
    const it = trip?.items.find((i) => i.business_id === id);
    return it ? it.day : null;
  };

  const addService = async (v: ServiceCard) => {
    if (!trip) {
      haptic.warning();
      router.push({ pathname: '/trip/new', params: { dest: v.destination_slug ?? where ?? '' } });
      return;
    }
    const already = addedDay(v.id);
    if (already !== null) {
      router.navigate('/profile');
      return;
    }
    setAdding(v.id);
    try {
      await run((id) => api.addPlanItem(id, { day, at: defaultTime(v.kind), title: v.name, note: [v.tagline, v.duration_label].filter(Boolean).join(' · '), business_id: v.id }));
      haptic.success();
      toast(`Added to ${dayTitle(trip, day)}`);
    } catch (e) {
      toast(errorMessage(e), 'error');
    } finally {
      setAdding(null);
    }
  };

  const sub = trip
    ? trip.start_date && trip.end_date
      ? `${trip.destination.name} · ${dateRange(trip.start_date, trip.end_date)} · ${trip.adults + trip.kids} people`
      : `${trip.destination.name} · idea, no dates yet`
    : dest
      ? `${dest.name} · no trip yet`
      : '';

  return (
    <ScrollView
      ref={scroller}
      style={{ flex: 1, backgroundColor: C.page }}
      contentContainerStyle={{ paddingTop: insets.top + 16, paddingBottom: insets.bottom + 130, gap: 22 }}
      showsVerticalScrollIndicator={false}
      refreshControl={
        <RefreshControl
          refreshing={data.refreshing}
          tintColor={C.primary}
          onRefresh={() => {
            data.reload(true);
            refresh();
          }}
        />
      }
    >
      <FadeIn style={[styles.between, { paddingHorizontal: 24, alignItems: 'flex-start' }]}>
        <View style={{ flex: 1, gap: 2 }}>
          <T size={28} weight="800" style={{ letterSpacing: -0.8, lineHeight: 34 }}>
            Book
          </T>
          <T size={14} color={C.muted} lines={2}>
            Book stays and services{sub ? ` · ${sub}` : ''}
          </T>
        </View>
        <PressableScale onPress={() => router.navigate('/profile')} accessibilityRole="link" style={styles.myPlans}>
          <T size={14} weight="700" color={C.primary}>
            My plans ›
          </T>
        </PressableScale>
      </FadeIn>

      {/* Which place: your trips first, then any destination */}
      <FadeIn index={1}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: 24 }}>
          {trips.map((t) => (
            <Chip
              key={t.id}
              label={tripLabel(t)}
              icon="briefcase-outline"
              on={trip?.id === t.id}
              tone="blue"
              onPress={() => {
                smooth();
                setSlug(t.destination.slug);
                choose(t.id);
              }}
            />
          ))}
          {(places.data ?? [])
            .filter((d) => !trips.some((t) => t.destination.slug === d.slug))
            .map((d) => (
              <Chip
                key={d.slug}
                label={d.name}
                on={!trip && where === d.slug}
                onPress={() => {
                  smooth();
                  setSlug(d.slug);
                }}
              />
            ))}
        </ScrollView>
      </FadeIn>

      {!trip && ready && dest ? (
        <FadeIn index={2} style={{ paddingHorizontal: 24 }}>
          <PressableScale haptic="firm" onPress={() => router.push({ pathname: '/trip/new', params: { dest: dest.slug } })} style={styles.planCta}>
            <Ionicons name="calendar-outline" size={22} color={C.primary} />
            <View style={{ flex: 1 }}>
              <T size={15} weight="700" color="#1E3A8A">
                Planning {dest.name}?
              </T>
              <T size={13} color={C.primary}>
                Add your dates to see totals and put services into your days.
              </T>
            </View>
            <Ionicons name="chevron-forward" size={18} color={C.primary} />
          </PressableScale>
        </FadeIn>
      ) : null}

      <View style={{ gap: 12 }}>
        <View style={[styles.between, { paddingHorizontal: 24, alignItems: 'flex-end' }]}>
          <View style={{ flex: 1, gap: 2 }}>
            <T size={20} weight="800" style={{ letterSpacing: -0.4 }}>
              Stays available
            </T>
            <T size={13} color={C.muted}>
              {trip?.start_date && trip.end_date ? `${dateRange(trip.start_date, trip.end_date)} · ${nights} ${nights === 1 ? 'night' : 'nights'} · ` : ''}
              best fit first
            </T>
          </View>
          {user?.needs.length ? (
            <View style={styles.amber}>
              <T size={12} weight="700" color={C.amberInk}>
                {user.needs.slice(0, 3).map((n) => NEED_SHORT[n] ?? n).join(' · ')}
              </T>
            </View>
          ) : null}
        </View>
        <View style={{ paddingHorizontal: 24, gap: 10 }}>
          {data.loading ? (
            <>
              <Skeleton style={{ height: 150, borderRadius: 22 }} />
              <Skeleton style={{ height: 150, borderRadius: 22 }} />
            </>
          ) : data.error ? (
            <ErrorState message={data.error.message} onRetry={() => data.reload()} />
          ) : (data.data?.stays ?? []).length === 0 ? (
            <T color={C.muted}>No stays here yet.</T>
          ) : (
            data.data?.stays.map((s, i) => (
              <FadeIn key={s.id} index={i}>
                <StayBookCard s={s} nights={nights} bookedId={bookedBy.get(s.id)} />
              </FadeIn>
            ))
          )}
        </View>
      </View>

      <View
        style={{ gap: 12 }}
        onLayout={(e) => {
          servicesY.current = e.nativeEvent.layout.y;
        }}
      >
        <View style={{ paddingHorizontal: 24, gap: 2 }}>
          <T size={20} weight="800" style={{ letterSpacing: -0.4 }}>
            Services available
          </T>
          <T size={13} color={C.muted}>
            Near your stay · tap one for details, reviews and the map
          </T>
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: 24 }}>
          {cats.map((c) => (
            <Chip
              key={c.key}
              label={c.label}
              on={svcCat === c.key}
              onPress={() => {
                smooth();
                setSvcCat(c.key);
              }}
            />
          ))}
        </ScrollView>
        {trip ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, paddingHorizontal: 24, alignItems: 'center' }}>
            <T size={13} weight="600" color={C.muted}>
              Add to
            </T>
            {Array.from({ length: trip.day_count }, (_, i) => (
              <Chip key={i} small tone="blue" label={`Day ${i + 1}`} on={day === i} onPress={() => setDay(i)} />
            ))}
          </ScrollView>
        ) : null}
        <View style={{ paddingHorizontal: 24, gap: 8 }}>
          {data.loading ? <Skeleton style={{ height: 70, borderRadius: 18 }} /> : null}
          {services.map((v, i) => (
            <FadeIn key={v.id} index={i}>
              <ServiceRow
                v={v}
                open={openId === v.id}
                onToggle={() => {
                  smooth(260);
                  setOpenId(openId === v.id ? null : v.id);
                }}
                addedDay={addedDay(v.id)}
                day={day}
                hasTrip={!!trip}
                adding={adding === v.id}
                onAdd={() => addService(v)}
              />
            </FadeIn>
          ))}
          {!data.loading && services.length === 0 ? <T color={C.muted}>No services here yet.</T> : null}
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  myPlans: { height: 40, paddingHorizontal: 12, borderRadius: 20, backgroundColor: C.white, borderWidth: 1, borderColor: C.line, justifyContent: 'center' },
  planCta: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 18, backgroundColor: C.soft, borderWidth: 2, borderStyle: 'dashed', borderColor: '#93C5FD' },
  amber: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 9, backgroundColor: C.amberSoft },
  stay: { padding: 10, borderRadius: 18, backgroundColor: C.white, borderWidth: 1.5, borderColor: C.line, gap: 10 },
  stayBooked: { borderColor: '#A5B4FC' },
  stayTile: { width: 84, height: 84, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  ghost: { height: 42, borderRadius: 12, borderWidth: 1.5, borderColor: C.ink, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5 },
  solid: { height: 42, borderRadius: 12, backgroundColor: C.ink, alignItems: 'center', justifyContent: 'center' },
  svc: { borderRadius: 18, backgroundColor: C.white, borderWidth: 1, borderColor: C.line, overflow: 'hidden' },
  svcIcon: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  add: { height: 40, minWidth: 72, paddingHorizontal: 12, borderRadius: 12, backgroundColor: C.soft, alignItems: 'center', justifyContent: 'center' },
  fact: { flex: 1, padding: 8, borderRadius: 12, backgroundColor: '#F8FAFC', gap: 1 },
  review: { padding: 10, borderRadius: 14, backgroundColor: '#F8FAFC', gap: 3 },
});

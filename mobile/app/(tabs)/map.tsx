import { Ionicons } from '@expo/vector-icons';
import * as Location from 'expo-location';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Image, Linking, PanResponder, ScrollView, StyleSheet, TextInput, View, useWindowDimensions } from 'react-native';
import MapView, { Circle, Marker, Polyline } from 'react-native-maps';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { api, mediaUrl } from '../../src/api';
import { useAuth } from '../../src/auth';
import { money } from '../../src/format';
import { SPOT, type SpotKind, haversine, km, serviceMeta, shadowCard, shadowSoft } from '../../src/kit';
import { PlanSheet, defaultTime, useAddToPlan } from '../../src/plan';
import { todayIndex, useTrips } from '../../src/trips';
import type { DestinationCard, MapData } from '../../src/types';
import { C, Chip, type IconName, PressableScale, T, haptic, smooth, useToast } from '../../src/ui';
import { useAsync } from '../../src/useAsync';
import { dialog } from '../../src/dialog';

type Cat = 'all' | 'stay' | 'photo' | 'quiet' | 'todo' | 'service';
const CATS: { key: Cat; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'stay', label: 'Stays' },
  { key: 'photo', label: 'Photo spots' },
  { key: 'quiet', label: 'Quiet' },
  { key: 'todo', label: 'To do' },
  { key: 'service', label: 'Services' },
];
const ORDER: SpotKind[] = ['stay', 'photo', 'quiet', 'todo', 'service'];
const RADII = [1, 5, 10];
const FAR_KM = 60; // further than this from a destination, "near me" means its centre

interface Pin {
  key: string; // "stay:<id>", "service:<id>", "place:<id>"
  kind: SpotKind;
  icon: IconName;
  color: string;
  name: string;
  short: string;
  extra: string;
  lat: number;
  lng: number;
  link?: string;
  addKind?: 'stay' | 'service' | 'photo' | 'quiet' | 'todo';
  at?: string;
  businessId?: string;
  placeId?: number;
  photo?: string; // an example shot, for photo spots
  credit?: string;
}

function pinsFrom(data: MapData): Pin[] {
  const out: Pin[] = [];
  for (const s of data.stays) {
    out.push({
      key: `stay:${s.id}`,
      kind: 'stay',
      icon: SPOT.stay.icon,
      color: SPOT.stay.color,
      name: s.name,
      short: s.name.split(' ').slice(0, 2).join(' '),
      extra: [s.fit != null ? `${s.fit} fit` : null, `${money(s.from_price_cents, s.currency)} / night`, s.rating != null ? ` ${s.rating}` : null].filter(Boolean).join(' · '),
      lat: s.lat,
      lng: s.lng,
      link: `/stay/${s.id}`,
    });
  }
  for (const v of data.services) {
    const m = serviceMeta(v.kind);
    out.push({
      key: `service:${v.id}`,
      kind: 'service',
      icon: m.icon,
      color: SPOT.service.color,
      name: v.name,
      short: m.label.split(' ')[0],
      extra: [v.tagline, `from ${money(v.from_price_cents, v.currency)}`].filter(Boolean).join(' · '),
      lat: v.lat,
      lng: v.lng,
      link: `/service/${v.id}`,
      addKind: 'service',
      at: defaultTime(v.kind),
      businessId: v.id,
    });
  }
  for (const p of data.places) {
    const spot = SPOT[p.kind];
    out.push({
      key: `place:${p.id}`,
      kind: p.kind,
      icon: spot.icon,
      color: spot.color,
      name: p.name,
      short: p.name.split(' ').slice(0, 2).join(' '),
      extra: [p.note, p.best_time ? `best ${p.best_time}` : null].filter(Boolean).join(' · '),
      lat: p.lat,
      lng: p.lng,
      addKind: p.kind,
      at: defaultTime(p.kind),
      placeId: p.id,
      photo: p.photo_url ? mediaUrl(p.photo_url) : undefined,
      credit: p.photo_credit || undefined,
    });
  }
  return out;
}

function PinView({ pin, picked, dim }: { pin: Pin; picked: boolean; dim: boolean }) {
  return (
    <View style={{ alignItems: 'center', opacity: dim ? 0.35 : 1 }}>
      {picked ? (
        <View style={[styles.pinLabel, shadowSoft]}>
          <T size={12} weight="700" lines={1}>
            {pin.short}
          </T>
        </View>
      ) : null}
      <View style={[styles.pin, { backgroundColor: pin.color, borderColor: picked ? C.ink : C.white }, picked ? styles.pinBig : null]}>
        <Ionicons name={pin.icon} size={picked ? 18 : 15} color={C.white} />
      </View>
    </View>
  );
}

export default function MapScreen() {
  const params = useLocalSearchParams<{ dest?: string; cat?: string; near?: string; focus?: string }>();
  const { user } = useAuth();
  const { current } = useTrips();
  const toast = useToast();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const map = useRef<MapView>(null);
  const plan = useAddToPlan();

  const places = useAsync(() => api.destinations(), [user?.id]);
  const [slug, setSlug] = useState<string | null>(params.dest || null);
  const [cat, setCat] = useState<Cat>((params.cat as Cat) || 'all');
  const [query, setQuery] = useState('');
  const [near, setNear] = useState(params.near === '1');
  const [radius, setRadius] = useState(5);
  const [me, setMe] = useState<{ lat: number; lng: number } | null>(null);
  const [measure, setMeasure] = useState(false);
  const [from, setFrom] = useState<Pin | null>(null);
  const [to, setTo] = useState<Pin | null>(null);
  const [picked, setPicked] = useState<Pin | null>(null);
  const [tracks, setTracks] = useState(true);
  const [choosing, setChoosing] = useState(false);
  const pendingFocus = useRef<string | null>(params.focus ?? null);
  // Today's plan, when you are on a trip to the place shown.
  const tDay = current ? todayIndex(current) : null;
  const todayStops = current && tDay != null && (!slug || slug === current.destination.slug) ? current.items.filter((i) => i.day === tDay).sort((a, b) => a.at.localeCompare(b.at)) : [];
  const routeKm = todayStops.reduce((sum, it, i) => {
    const prev = todayStops[i - 1];
    return prev && prev.lat != null && prev.lng != null && it.lat != null && it.lng != null ? sum + haversine({ lat: prev.lat, lng: prev.lng }, { lat: it.lat, lng: it.lng }) : sum;
  }, 0);

  // Which destination: the one asked for, else your current trip's, else the top trending one.
  useEffect(() => {
    if (params.dest) setSlug(params.dest);
  }, [params.dest]);
  useEffect(() => {
    if (params.cat) setCat(params.cat as Cat);
  }, [params.cat]);
  useEffect(() => {
    if (params.near === '1') setNear(true);
  }, [params.near]);
  useEffect(() => {
    if (params.focus) pendingFocus.current = params.focus;
  }, [params.focus]);
  // Where you are, found once when the map opens, so it starts on you.
  const [located, setLocated] = useState(false);
  const startOnMe = useRef(!params.dest && !params.focus);
  useEffect(() => {
    if (!startOnMe.current) {
      setLocated(true);
      return;
    }
    let alive = true;
    const give = setTimeout(() => alive && setLocated(true), 6000); // don't wait forever for GPS
    (async () => {
      try {
        const perm = await Location.getForegroundPermissionsAsync();
        const ok = perm.status === 'granted' || (perm.canAskAgain && (await Location.requestForegroundPermissionsAsync()).status === 'granted');
        if (!ok) return;
        const last = await Location.getLastKnownPositionAsync();
        if (last && alive) setMe({ lat: last.coords.latitude, lng: last.coords.longitude });
        const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
        if (alive) setMe({ lat: pos.coords.latitude, lng: pos.coords.longitude });
      } catch {
        // No location: the map simply opens on a destination instead.
      } finally {
        clearTimeout(give);
        if (alive) setLocated(true);
      }
    })();
    return () => {
      alive = false;
      clearTimeout(give);
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Pick a destination: the one you are in, else your trip's, else the first.
  useEffect(() => {
    if (slug || !located || !places.data?.length) return;
    const here = me
      ? places.data
          .map((d) => ({ d, km: haversine(me, { lat: d.lat, lng: d.lng }) }))
          .sort((a, b) => a.km - b.km)
          .find((x) => x.km <= FAR_KM)?.d
      : undefined;
    setSlug(here?.slug ?? current?.destination.slug ?? places.data[0].slug);
    if (me && !here) toast('Romoa has no places near you yet. Tap a destination above to explore it.', 'info');
  }, [slug, located, me, current, places.data]); // eslint-disable-line react-hooks/exhaustive-deps

  const dest: DestinationCard | undefined = places.data?.find((d) => d.slug === slug);
  const centre = dest ? { lat: dest.lat, lng: dest.lng } : null;
  const meIsClose = !!(me && centre && haversine(me, centre) <= FAR_KM);
  const origin = near ? (meIsClose ? me : centre) : null;

  const data = useAsync(() => (slug ? api.map(slug, origin ?? centre) : Promise.resolve(null)), [slug, origin?.lat, origin?.lng, user?.needs.join(',')]);
  const pins = useMemo(() => (data.data ? pinsFrom(data.data) : []), [data.data]);

  // Custom pins draw once, then stop re-rendering (much smoother panning).
  useEffect(() => {
    setTracks(true);
    const t = setTimeout(() => setTracks(false), 900);
    return () => clearTimeout(t);
  }, [pins, picked?.key, from?.key, to?.key, cat]);

  // Fly to the destination when it changes. The first time, stay on you if we know where you are.
  useEffect(() => {
    if (!centre) return;
    if (startOnMe.current && me) {
      startOnMe.current = false;
      map.current?.animateToRegion({ latitude: me.lat, longitude: me.lng, latitudeDelta: 0.04, longitudeDelta: 0.04 }, 650);
      return;
    }
    startOnMe.current = false;
    map.current?.animateToRegion({ latitude: centre.lat, longitude: centre.lng, latitudeDelta: 0.14, longitudeDelta: 0.14 }, 650);
    setPicked(null);
    setFrom(null);
    setTo(null);
  }, [slug, centre?.lat]); // eslint-disable-line react-hooks/exhaustive-deps

  // Find where you are when "Near me" is on.
  const locate = useCallback(async () => {
    try {
      const perm = await Location.requestForegroundPermissionsAsync();
      if (perm.status !== 'granted') {
        setNear(false);
        dialog('Location is off', 'Allow location access to see what is near you.', [
          { text: 'Not now', style: 'cancel' },
          { text: 'Open settings', onPress: () => Linking.openSettings() },
        ]);
        return;
      }
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      setMe({ lat: pos.coords.latitude, lng: pos.coords.longitude });
      if (!near) {
        map.current?.animateToRegion({ latitude: pos.coords.latitude, longitude: pos.coords.longitude, latitudeDelta: 0.03, longitudeDelta: 0.03 }, 500);
      }
    } catch {
      toast("Couldn't find your location. Try again outside or with Wi-Fi on.", 'error');
    }
  }, [toast, near]);

  useEffect(() => {
    if (near && !me) locate();
  }, [near, me, locate]);

  // Tell people once when they are far from the destination they are looking at.
  const toldFar = useRef<string | null>(null);
  useEffect(() => {
    if (!near || !me || !centre || !dest || meIsClose || toldFar.current === dest.slug) return;
    toldFar.current = dest.slug;
    toast(`You're ${Math.round(haversine(me, centre))} km from ${dest.name}, so distances are from the centre.`, 'info');
  }, [near, me, centre, dest, meIsClose, toast]);

  useEffect(() => {
    if (!near || !origin) return;
    const delta = (radius / 111) * 2.6;
    map.current?.animateToRegion({ latitude: origin.lat, longitude: origin.lng, latitudeDelta: delta, longitudeDelta: delta }, 600);
  }, [near, origin?.lat, origin?.lng, radius]); // eslint-disable-line react-hooks/exhaustive-deps

  const q = query.trim().toLowerCase();
  const inCat = (p: Pin) => cat === 'all' || p.kind === cat;
  const inQuery = (p: Pin) => !q || `${p.name} ${p.extra}`.toLowerCase().includes(q);
  const distanceOf = (p: Pin) => (origin ? haversine(origin, p) : centre ? haversine(centre, p) : 0);
  const inRadius = (p: Pin) => !near || !origin || distanceOf(p) <= radius;
  const visible = pins.filter(inCat).filter(inQuery);

  const select = (p: Pin, fly = true) => {
    haptic.select();
    if (measure) {
      if (!from || (from && to)) {
        setFrom(p);
        setTo(null);
      } else if (p.key !== from.key) {
        setTo(p);
        haptic.success();
        map.current?.fitToCoordinates(
          [
            { latitude: from.lat, longitude: from.lng },
            { latitude: p.lat, longitude: p.lng },
          ],
          { edgePadding: { top: 160, right: 60, bottom: 320, left: 60 }, animated: true },
        );
      }
      return;
    }
    smooth(200);
    setPicked(p);
    if (fly) map.current?.animateToRegion({ latitude: p.lat - 0.006, longitude: p.lng, latitudeDelta: 0.035, longitudeDelta: 0.035 }, 500);
  };

  // Open a pin that another screen asked for ("See on map").
  useEffect(() => {
    if (!pendingFocus.current || !pins.length) return;
    const p = pins.find((x) => x.key === pendingFocus.current);
    pendingFocus.current = null;
    if (p) {
      setCat('all');
      setTimeout(() => select(p), 400);
    }
  }, [pins]); // eslint-disable-line react-hooks/exhaustive-deps

  // ----- the sheet at the bottom: drag it up for the list -----
  const low = height - 230 - insets.bottom; // collapsed: a peek above the tab bar
  const high = Math.max(insets.top + 170, height * 0.38);
  const sheetY = useRef(new Animated.Value(low)).current;
  const sheetAt = useRef(low);
  const snap = useCallback(
    (to: number) => {
      sheetAt.current = to;
      Animated.spring(sheetY, { toValue: to, useNativeDriver: true, speed: 14, bounciness: 3 }).start();
    },
    [sheetY],
  );
  useEffect(() => {
    snap(sheetAt.current === high ? high : low);
  }, [low, high, snap]);
  const lowRef = useRef(low);
  const highRef = useRef(high);
  const snapRef = useRef(snap);
  lowRef.current = low;
  highRef.current = high;
  snapRef.current = snap;
  const pan = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dy) > 6,
      onPanResponderMove: (_, g) => sheetY.setValue(Math.min(lowRef.current + 40, Math.max(highRef.current - 30, sheetAt.current + g.dy))),
      onPanResponderRelease: (_, g) => {
        const goUp = g.vy < -0.3 || (g.vy <= 0.3 && sheetAt.current + g.dy < (lowRef.current + highRef.current) / 2);
        haptic.select();
        snapRef.current(goUp ? highRef.current : lowRef.current);
      },
    }),
  ).current;

  const groups = ORDER.filter((k) => cat === 'all' || cat === k)
    .map((k) => ({
      kind: k,
      items: visible
        .filter((p) => p.kind === k && inRadius(p))
        .map((p) => ({ p, d: distanceOf(p) }))
        .sort((a, b) => a.d - b.d),
    }))
    .filter((g) => g.items.length);

  const kmLine = from && to ? haversine(from, to) : 0;
  const placeName = dest?.name ?? 'here';
  const listTitle = near ? (meIsClose ? 'Around you' : `Around ${placeName} centre`) : `All of ${placeName}`;
  const listSub = near ? `Within ${radius} km · closest first` : `${visible.length} places · closest to the centre first`;

  const directions = (p: Pin) =>
    Linking.openURL(`https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lng}`).catch(() => toast("Couldn't open maps.", 'error'));

  return (
    <View style={{ flex: 1, backgroundColor: '#EAF1E4' }}>
      <MapView
        ref={map}
        style={StyleSheet.absoluteFill}
        initialRegion={{ latitude: centre?.lat ?? -4.0435, longitude: centre?.lng ?? 39.6682, latitudeDelta: 0.14, longitudeDelta: 0.14 }}
        showsUserLocation={!!me}
        showsMyLocationButton={false}
        showsPointsOfInterest={false}
        toolbarEnabled={false}
        onPress={() => {
          if (picked) {
            smooth(180);
            setPicked(null);
          }
        }}
        mapPadding={{ top: insets.top + 120, right: 0, bottom: 230, left: 0 }}
      >
        {near && origin ? (
          <Circle
            center={{ latitude: origin.lat, longitude: origin.lng }}
            radius={radius * 1000}
            strokeColor="rgba(29,78,216,0.5)"
            fillColor="rgba(29,78,216,0.08)"
            strokeWidth={2}
          />
        ) : null}
        {from && to ? (
          <Polyline
            coordinates={[
              { latitude: from.lat, longitude: from.lng },
              { latitude: to.lat, longitude: to.lng },
            ]}
            strokeColor={C.ink}
            strokeWidth={3}
            lineDashPattern={[8, 6]}
          />
        ) : null}
        {visible.map((p) => (
          <Marker
            key={p.key}
            coordinate={{ latitude: p.lat, longitude: p.lng }}
            onPress={(e: { stopPropagation?: () => void }) => {
              e.stopPropagation?.();
              select(p, false);
            }}
            tracksViewChanges={tracks}
            anchor={{ x: 0.5, y: 1 }}
            accessibilityLabel={`${p.name}, ${SPOT[p.kind].label}`}
          >
            <PinView pin={p} picked={picked?.key === p.key || from?.key === p.key || to?.key === p.key} dim={!measure && !inRadius(p)} />
          </Marker>
        ))}
      </MapView>

      {/* Top: where, search, filters */}
      <View style={[styles.top, { paddingTop: insets.top + 10 }]} pointerEvents="box-none">
        <View style={styles.searchRow}>
          <PressableScale onPress={() => setChoosing(true)} accessibilityRole="button" accessibilityLabel={`Destination: ${placeName}. Change`} style={[styles.where, shadowSoft]}>
            <Ionicons name="location" size={16} color={C.primary} />
            <T size={14} weight="700" lines={1}>
              {dest?.name ?? '…'}
            </T>
            <Ionicons name="chevron-down" size={14} color={C.muted} />
          </PressableScale>
          <View style={[styles.search, shadowSoft]}>
            <Ionicons name="search" size={16} color={C.faint} />
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder={`Search ${placeName}`}
              placeholderTextColor={C.faint}
              accessibilityLabel={`Search places in ${placeName}`}
              style={styles.searchInput}
            />
            {query ? (
              <PressableScale onPress={() => setQuery('')} accessibilityLabel="Clear search">
                <Ionicons name="close-circle" size={18} color={C.slate} />
              </PressableScale>
            ) : null}
          </View>
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: 16 }}>
          {CATS.map((c) => (
            <View key={c.key} style={shadowSoft}>
              <Chip
                label={c.label}
                on={cat === c.key}
                dot={c.key === 'all' ? undefined : SPOT[c.key].color}
                onPress={() => {
                  smooth(200);
                  setCat(c.key);
                  setPicked(null);
                }}
              />
            </View>
          ))}
        </ScrollView>
        <View style={styles.tools}>
          <PressableScale
            onPress={() => {
              smooth(200);
              setNear(!near);
              setMeasure(false);
            }}
            haptic="select"
            accessibilityRole="switch"
            accessibilityState={{ checked: near }}
            style={[styles.tool, shadowSoft, near ? { backgroundColor: C.ink } : null]}
          >
            <Ionicons name="navigate-outline" size={15} color={near ? C.white : C.ink} />
            <T size={13} weight="700" color={near ? C.white : C.ink}>
              Near me
            </T>
          </PressableScale>
          <PressableScale
            onPress={() => {
              smooth(200);
              setMeasure(!measure);
              setFrom(null);
              setTo(null);
              setPicked(null);
            }}
            haptic="select"
            accessibilityRole="switch"
            accessibilityState={{ checked: measure }}
            style={[styles.tool, shadowSoft, measure ? { backgroundColor: C.ink } : null]}
          >
            <Ionicons name="resize" size={15} color={measure ? C.white : C.ink} />
            <T size={13} weight="700" color={measure ? C.white : C.ink}>
              Distance
            </T>
          </PressableScale>
          <PressableScale
            onPress={async () => {
              if (!me) {
                await locate();
                return;
              }
              map.current?.animateToRegion({ latitude: me.lat, longitude: me.lng, latitudeDelta: 0.03, longitudeDelta: 0.03 }, 500);
            }}
            haptic="select"
            accessibilityRole="button"
            accessibilityLabel="Show where I am"
            style={[styles.tool, shadowSoft]}
          >
            <Ionicons name="locate-outline" size={16} color={C.ink} />
            <T size={13} weight="700">
              My location
            </T>
          </PressableScale>
          <PressableScale
            haptic="firm"
            onPress={() => router.push({ pathname: '/safety', params: slug ? { place: slug } : {} })}
            accessibilityRole="button"
            accessibilityLabel="SOS and safety"
            style={[styles.tool, shadowSoft, { backgroundColor: C.red }]}
          >
            <T size={13} weight="700" color={C.white}>
              SOS
            </T>
          </PressableScale>
          {data.loading ? (
            <View style={[styles.tool, shadowSoft]}>
              <T size={12} color={C.muted}>
                Loading…
              </T>
            </View>
          ) : null}
        </View>
      </View>

      {/* A chosen place */}
      {picked && !measure ? (
        <View style={[styles.card, shadowCard, { bottom: height - low + 12 }]}>
          {picked.photo ? (
            <View style={styles.shot}>
              <Image
                source={{ uri: picked.photo }}
                style={StyleSheet.absoluteFill}
                resizeMode="cover"
                accessibilityLabel={`Example photo at ${picked.name}`}
                accessibilityIgnoresInvertColors
              />
              <View style={styles.shotTag}>
                <Ionicons name="camera" size={12} color={C.white} />
                <T size={11} weight="700" color={C.white}>
                  The shot you can get here
                </T>
              </View>
              {picked.credit ? (
                <T size={9} color="rgba(255,255,255,0.85)" lines={1} style={styles.shotCredit}>
                  Photo: {picked.credit}
                </T>
              ) : null}
            </View>
          ) : null}
          <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
            <View style={[styles.cardIcon, { backgroundColor: picked.color }]}>
              <Ionicons name={picked.icon} size={20} color={C.white} />
            </View>
            <View style={{ flex: 1 }}>
              <T size={16} weight="700" lines={1}>
                {picked.name}
              </T>
              <T size={12} color={C.muted} lines={2}>
                {[SPOT[picked.kind].label, km(distanceOf(picked)) + (origin ? ' away' : ' from centre'), picked.extra].filter(Boolean).join(' · ')}
              </T>
            </View>
            <PressableScale onPress={() => setPicked(null)} accessibilityLabel="Close" style={styles.close}>
              <Ionicons name="close" size={16} color={C.muted} />
            </PressableScale>
          </View>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {picked.link ? (
              <PressableScale outerStyle={{ flex: 1 }} onPress={() => router.push(picked.link as never)} style={styles.cardBtn}>
                <T size={14} weight="700" color={C.primary}>
                  Details
                </T>
              </PressableScale>
            ) : null}
            {picked.addKind && slug ? (
              <PressableScale
                outerStyle={{ flex: 1 }}
                haptic="firm"
                onPress={() =>
                  plan.add({
                    destination_slug: slug,
                    destination_name: dest?.name,
                    title: picked.name,
                    note: picked.extra,
                    kind: picked.addKind ?? 'own',
                    at: picked.at ?? '12:00',
                    business_id: picked.businessId ?? null,
                    place_id: picked.placeId ?? null,
                  })
                }
                style={[styles.cardBtn, { backgroundColor: C.primary, borderColor: C.primary }]}
              >
                <T size={14} weight="700" color={C.white}>
                  + Add to plan
                </T>
              </PressableScale>
            ) : null}
            <PressableScale outerStyle={{ flex: 1 }} onPress={() => directions(picked)} style={styles.cardBtn}>
              <Ionicons name="navigate-outline" size={15} color={C.ink} />
              <T size={14} weight="700">
                Go
              </T>
            </PressableScale>
          </View>
        </View>
      ) : null}

      {/* The list, or the distance tool */}
      <Animated.View style={[styles.sheet, shadowCard, { height: height - high + 40, transform: [{ translateY: sheetY }] }]}>
        <View {...pan.panHandlers} style={styles.handleArea}>
          <PressableScale
            haptic={false}
            onPress={() => snap(sheetAt.current === high ? low : high)}
            accessibilityLabel="Show more or less of the list"
            style={{ alignItems: 'center', paddingVertical: 6 }}
          >
            <View style={styles.grip} />
          </PressableScale>
          {measure ? (
            <View style={{ gap: 4 }}>
              <View style={styles.between}>
                <T size={17} weight="700" lines={1} style={{ flex: 1 }}>
                  {!from ? 'Measure a distance' : !to ? `From ${from.name}` : `${from.short} → ${to.short}`}
                </T>
                {from ? (
                  <PressableScale
                    onPress={() => {
                      setFrom(null);
                      setTo(null);
                    }}
                    style={styles.clearBtn}
                  >
                    <T size={13} weight="700">
                      Clear
                    </T>
                  </PressableScale>
                ) : null}
              </View>
              <T size={13} color={C.muted}>
                {!from ? 'Tap the first place on the map.' : !to ? 'Now tap the second place.' : 'Straight-line estimate. Real routes can be longer.'}
              </T>
              {from && to ? (
                <View style={[styles.measureRow, { marginTop: 8 }]}>
                  {[
                    ['Distance', km(kmLine)],
                    ['By car', `${Math.max(1, Math.round(kmLine * 2.4))} min`],
                    ['Walking', `${Math.max(1, Math.round(kmLine * 12))} min`],
                  ].map(([l, v]) => (
                    <View key={l} style={styles.measureBox}>
                      <T size={11} weight="600" color={C.faint}>
                        {l}
                      </T>
                      <T size={17} weight="700">
                        {v}
                      </T>
                    </View>
                  ))}
                </View>
              ) : null}
            </View>
          ) : (
            <View style={{ gap: 8 }}>
              <View style={styles.between}>
                <View style={{ flex: 1 }}>
                  <T size={17} weight="700">
                    {listTitle}
                  </T>
                  <T size={13} color={C.muted}>
                    {listSub}
                  </T>
                </View>
                {near ? (
                  <View style={styles.radii}>
                    {RADII.map((r) => (
                      <PressableScale
                        key={r}
                        haptic="select"
                        onPress={() => {
                          smooth(200);
                          setRadius(r);
                        }}
                        style={[styles.radius, radius === r ? styles.radiusOn : null]}
                      >
                        <T size={12} weight="700" color={radius === r ? C.primary : C.muted}>
                          {r} km
                        </T>
                      </PressableScale>
                    ))}
                  </View>
                ) : null}
              </View>
            </View>
          )}
        </View>
        {!measure ? (
          <ScrollView contentContainerStyle={{ paddingHorizontal: 18, paddingBottom: 140, gap: 14 }} showsVerticalScrollIndicator={false}>
            {todayStops.length ? (
              <View style={styles.route}>
                <View style={styles.between}>
                  <View style={{ flex: 1, gap: 1 }}>
                    <T size={18} weight="800" style={{ letterSpacing: -0.3 }}>
                      Today's route
                    </T>
                    <T size={13} color={C.muted}>
                      {todayStops.length} {todayStops.length === 1 ? 'stop' : 'stops'}
                      {routeKm > 0 ? ` · ${routeKm.toFixed(1)} km in all` : ''}
                    </T>
                  </View>
                  <PressableScale onPress={() => router.navigate('/profile')} accessibilityRole="link">
                    <T size={13} weight="700" color={C.primary}>
                      Edit plan
                    </T>
                  </PressableScale>
                </View>
                {todayStops.map((it, i) => {
                  const prev = todayStops[i - 1];
                  const k = prev && prev.lat != null && prev.lng != null && it.lat != null && it.lng != null ? haversine({ lat: prev.lat, lng: prev.lng }, { lat: it.lat, lng: it.lng }) : null;
                  return (
                    <View key={it.id}>
                      {i > 0 ? (
                        <View style={styles.gap}>
                          <View style={styles.gapLine} />
                          <T size={12} weight="600" color={C.faint}>
                            {k != null ? `${Math.max(1, Math.round(k * 3))} min by car · ${k.toFixed(1)} km` : 'Then'}
                          </T>
                        </View>
                      ) : null}
                      <PressableScale
                        onPress={() => it.lat != null && it.lng != null && map.current?.animateToRegion({ latitude: it.lat, longitude: it.lng, latitudeDelta: 0.02, longitudeDelta: 0.02 }, 400)}
                        style={styles.stop}
                      >
                        <View style={[styles.stopNum, { backgroundColor: it.done ? C.green : C.primary }]}>
                          <T size={12} weight="800" color={C.white}>
                            {i + 1}
                          </T>
                        </View>
                        <View style={{ flex: 1 }}>
                          <T size={14} weight="700" color={it.done ? C.faint : C.ink} style={{ textDecorationLine: it.done ? 'line-through' : 'none' }}>
                            {it.title}
                          </T>
                          <T size={12} color={C.faint}>
                            {it.at.slice(0, 5)}
                            {it.note ? ` · ${it.note}` : ''}
                          </T>
                        </View>
                        {it.done ? (
                          <T size={12} weight="700" color={C.green}>
                            Done
                          </T>
                        ) : null}
                      </PressableScale>
                    </View>
                  );
                })}
              </View>
            ) : null}
            {groups.length === 0 && !data.loading ? (
              <T size={14} color={C.muted}>
                {near ? 'Nothing this close yet. Try a bigger circle.' : q ? `Nothing called “${query.trim()}” here.` : 'Nothing to show here yet.'}
              </T>
            ) : null}
            {groups.map((g) => (
              <View key={g.kind} style={{ gap: 6 }}>
                <View style={styles.between}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <View style={[styles.dot, { backgroundColor: SPOT[g.kind].color }]} />
                    <T size={13} weight="700" color={C.muted}>
                      {SPOT[g.kind].label.toUpperCase()}
                    </T>
                  </View>
                  <T size={12} weight="700" color={C.faint}>
                    {g.items.length}
                  </T>
                </View>
                {g.items.map(({ p, d }) => (
                  <PressableScale
                    key={p.key}
                    onPress={() => {
                      snap(low);
                      select(p);
                    }}
                    style={[styles.row, picked?.key === p.key ? styles.rowOn : null]}
                  >
                    <View style={[styles.rowIcon, { backgroundColor: p.color }]}>
                      <Ionicons name={p.icon} size={15} color={C.white} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <T size={14} weight="700" lines={1}>
                        {p.name}
                      </T>
                      <T size={12} color={C.muted} lines={1}>
                        {km(d)} · {p.extra}
                      </T>
                    </View>
                    <Ionicons name="chevron-forward" size={16} color={C.slate} />
                  </PressableScale>
                ))}
              </View>
            ))}
          </ScrollView>
        ) : null}
      </Animated.View>

      <PlanSheet visible={choosing} onClose={() => setChoosing(false)}>
        <T size={18} weight="700">
          Show the map of
        </T>
        <View style={{ gap: 8 }}>
          {(places.data ?? []).map((d) => (
            <PressableScale
              key={d.slug}
              onPress={() => {
                setChoosing(false);
                setSlug(d.slug);
              }}
              style={[styles.row, d.slug === slug ? styles.rowOn : null]}
            >
              <Ionicons name="location" size={18} color={C.primary} />
              <T size={15} weight="700" style={{ flex: 1 }}>
                {d.name}
                <T size={14} color={C.muted}>
                  {' '}
                  · {d.country}
                </T>
              </T>
              {d.slug === slug ? <Ionicons name="checkmark" size={18} color={C.primary} /> : null}
            </PressableScale>
          ))}
        </View>
      </PlanSheet>
      {plan.sheet}
    </View>
  );
}

const styles = StyleSheet.create({
  route: { padding: 14, borderRadius: 18, backgroundColor: C.white, borderWidth: 1, borderColor: C.line, gap: 6 },
  gap: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingLeft: 13, paddingVertical: 2 },
  gapLine: { width: 2, height: 22, borderRadius: 1, backgroundColor: '#93C5FD' },
  stop: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 6 },
  stopNum: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  top: { position: 'absolute', left: 0, right: 0, top: 0, gap: 10 },
  searchRow: { flexDirection: 'row', gap: 8, paddingHorizontal: 16 },
  where: { height: 48, paddingHorizontal: 12, borderRadius: 16, backgroundColor: C.white, flexDirection: 'row', alignItems: 'center', gap: 5, maxWidth: 150 },
  search: { flex: 1, height: 48, borderRadius: 16, backgroundColor: C.white, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, gap: 6 },
  searchInput: { flex: 1, fontSize: 14, color: C.ink, paddingVertical: 0 },
  tools: { alignSelf: 'flex-end', alignItems: 'flex-end', gap: 8, paddingRight: 16, marginTop: 6 },
  tool: { height: 44, paddingHorizontal: 14, borderRadius: 14, backgroundColor: C.white, flexDirection: 'row', alignItems: 'center', gap: 6 },
  pin: { width: 34, height: 34, borderRadius: 17, borderWidth: 2.5, alignItems: 'center', justifyContent: 'center' },
  pinBig: { width: 42, height: 42, borderRadius: 21, borderWidth: 3 },
  pinLabel: { marginBottom: 4, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8, backgroundColor: C.white, maxWidth: 140 },
  card: { position: 'absolute', left: 16, right: 16, padding: 14, borderRadius: 22, backgroundColor: C.white, gap: 12 },
  shot: { height: 150, borderRadius: 16, overflow: 'hidden', backgroundColor: '#E2E8F0' },
  shotCredit: { position: 'absolute', right: 10, top: 8, left: 60, textAlign: 'right', textShadowColor: 'rgba(0,0,0,0.6)', textShadowRadius: 3 },
  shotTag: {
    position: 'absolute',
    left: 10,
    bottom: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: 'rgba(15,23,42,0.6)',
  },
  cardIcon: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  close: { width: 32, height: 32, borderRadius: 16, backgroundColor: '#F1F5F9', alignItems: 'center', justifyContent: 'center' },
  cardBtn: { height: 42, borderRadius: 12, borderWidth: 1.5, borderColor: C.edge, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5 },
  sheet: { position: 'absolute', left: 0, right: 0, top: 0, backgroundColor: C.page, borderTopLeftRadius: 26, borderTopRightRadius: 26 },
  handleArea: { paddingHorizontal: 18, paddingBottom: 10 },
  grip: { width: 40, height: 5, borderRadius: 3, backgroundColor: C.edge },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  radii: { flexDirection: 'row', padding: 3, borderRadius: 12, backgroundColor: '#E2E8F0' },
  radius: { height: 30, paddingHorizontal: 8, borderRadius: 9, justifyContent: 'center' },
  radiusOn: { backgroundColor: C.white },
  dot: { width: 8, height: 8, borderRadius: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, borderRadius: 16, backgroundColor: C.white, borderWidth: 1, borderColor: C.line },
  rowOn: { borderColor: C.primary, backgroundColor: C.soft },
  rowIcon: { width: 32, height: 32, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  clearBtn: { height: 32, paddingHorizontal: 12, borderRadius: 10, backgroundColor: '#F1F5F9', justifyContent: 'center' },
  measureRow: { flexDirection: 'row', gap: 8 },
  measureBox: { flex: 1, padding: 10, borderRadius: 14, backgroundColor: C.white, borderWidth: 1, borderColor: C.line, gap: 2 },
});

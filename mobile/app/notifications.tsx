import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, Switch, View } from 'react-native';

import { api, errorMessage } from '../src/api';
import { useAuth } from '../src/auth';
import { readCache, writeCache } from '../src/cache';
import { ago } from '../src/kit';
import { useTrips } from '../src/trips';
import type { AppNotification, NotifyPrefs, Trip } from '../src/types';
import { C, Card, Empty, ErrorState, FadeIn, PressableScale, RoundButton, Screen, Segmented, Skeleton, T, haptic, smooth, useToast } from '../src/ui';
import { forecast } from '../src/weather';

type Tab = 'all' | 'trips' | 'community';
const WEATHER_READ = 'weather-read';

// A line icon for each kind, as on the board (the server's emoji is not shown).
const KIND_ICON: Record<AppNotification['kind'], keyof typeof Ionicons.glyphMap> = {
  pay: 'alarm-outline', trip: 'checkmark', memory: 'images-outline', rate: 'star-outline', social: 'thumbs-up-outline', weather: 'rainy-outline',
  alert: 'warning-outline', news: 'newspaper-outline', help: 'help-buoy-outline', message: 'chatbubble-outline', booking: 'bed-outline', business: 'storefront-outline', romoa: 'megaphone-outline',
};

/** Rain warnings for upcoming trip days, worked out on the phone from the forecast. */
async function weatherAlerts(trips: Trip[], read: string[]): Promise<AppNotification[]> {
  const out: AppNotification[] = [];
  for (const t of trips) {
    if (!t.start_date) continue;
    const days = await forecast(t.destination.lat, t.destination.lng, t.start_date, t.day_count).catch(() => []);
    for (const w of days) {
      if (!w.wet || w.rain < 60) continue;
      const key = `weather:${t.id}:${w.date}`;
      const when = new Date(`${w.date}T08:00:00`);
      out.push({
        key,
        kind: 'weather',
        icon: w.icon,
        title: `${w.label[0].toUpperCase()}${w.label.slice(1)} expected in ${t.destination.name}`,
        body: `${w.rain}% chance on ${when.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })}. Move outdoor plans or pack a rain jacket.`,
        action: 'See your plan',
        link: '/profile',
        at: new Date(Math.min(Date.now(), when.getTime() - 2 * 86_400_000)).toISOString(),
        unread: !read.includes(key),
      });
    }
  }
  return out;
}

const isToday = (iso: string) => new Date(iso).toDateString() === new Date().toDateString();

export default function Notifications() {
  const toast = useToast();
  const { trips } = useTrips();
  const { user } = useAuth();
  // Businesses see bookings, messages and listing news; trip tabs and settings are for travellers.
  const forBusiness = user?.role === 'business';
  const [tab, setTab] = useState<Tab>('all');
  const [items, setItems] = useState<AppNotification[] | null>(null);
  const [prefs, setPrefs] = useState<NotifyPrefs | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    try {
      const [server, p, read] = await Promise.all([api.notifications(), api.notifySettings(), readCache<string[]>(WEATHER_READ)]);
      const weather = p.weather && !forBusiness ? await weatherAlerts(trips, read?.data ?? []) : [];
      const all = [...server, ...weather].sort((a, b) => b.at.localeCompare(a.at));
      smooth();
      setItems(all);
      setPrefs(p);
    } catch (e) {
      setError(errorMessage(e));
    }
  }, [trips, forBusiness]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const markRead = async (keys: string[]) => {
    if (!keys.length) return;
    smooth();
    setItems((list) => list?.map((n) => (keys.includes(n.key) ? { ...n, unread: false } : n)) ?? null);
    const weather = keys.filter((k) => k.startsWith('weather:'));
    if (weather.length) {
      const read = (await readCache<string[]>(WEATHER_READ))?.data ?? [];
      writeCache(WEATHER_READ, [...new Set([...read, ...weather])].slice(-200));
    }
    const server = keys.filter((k) => !k.startsWith('weather:'));
    if (server.length) api.markRead(server).catch(() => undefined);
  };

  const open = (n: AppNotification) => {
    if (n.unread) markRead([n.key]);
    if (n.link) router.push(n.link as never);
  };

  const setPref = async (k: keyof NotifyPrefs, v: boolean) => {
    if (!prefs) return;
    const next = { ...prefs, [k]: v };
    haptic.select();
    setPrefs(next);
    try {
      await api.setNotifySettings(next);
      load();
    } catch (e) {
      setPrefs(prefs);
      toast(errorMessage(e), 'error');
    }
  };

  const shown = (items ?? []).filter((n) => (tab === 'all' ? true : tab === 'community' ? n.kind === 'social' || n.kind === 'news' : n.kind !== 'social' && n.kind !== 'news'));
  const unread = (items ?? []).filter((n) => n.unread);
  const today = shown.filter((n) => isToday(n.at));
  const earlier = shown.filter((n) => !isToday(n.at));

  return (
    <Screen
      background={C.page}
      bottomSpace={40}
      refreshing={refreshing}
      onRefresh={async () => {
        setRefreshing(true);
        await load();
        setRefreshing(false);
      }}
    >
      <View style={styles.pad}>
        <FadeIn style={{ gap: 14 }}>
          <View style={styles.top}>
            <RoundButton icon="chevron-back" label="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace(forBusiness ? '/business' : '/'))} />
            <T size={17} weight="800" style={{ position: 'absolute', left: 0, right: 0, textAlign: 'center', zIndex: -1 }}>
              Notifications
            </T>
            {unread.length ? (
              <PressableScale
                onPress={() => {
                  haptic.firm();
                  markRead(unread.map((n) => n.key));
                }}
                accessibilityRole="button"
                hitSlop={10}
              >
                <T size={13} weight="700" color={C.primary}>
                  Mark all read
                </T>
              </PressableScale>
            ) : (
              <View style={{ width: 44 }} />
            )}
          </View>
        </FadeIn>

        {forBusiness ? null : (
        <Segmented<Tab>
          value={tab}
          onChange={(t) => {
            smooth();
            setTab(t);
          }}
          options={[
            { key: 'all', label: 'All' },
            { key: 'trips', label: 'Trips' },
            { key: 'community', label: 'Community' },
          ]}
        />
        )}

        {error && !items ? (
          <ErrorState message={error} onRetry={load} />
        ) : !items ? (
          <View style={{ gap: 10 }}>
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} style={{ height: 86 }} />
            ))}
          </View>
        ) : shown.length === 0 ? (
          <Empty
            icon="notifications-outline"
            title="Nothing here yet"
            body={forBusiness ? "New bookings, guest messages and news about your listings will show up here." : "Trip reminders, payments and replies to your tips will show up here."}
          />
        ) : (
          <View style={{ gap: 16 }}>
            {[
              ['Today', today],
              ['Earlier', earlier],
            ].map(([label, list]) =>
              (list as AppNotification[]).length ? (
                <View key={label as string} style={{ gap: 8 }}>
                  <T size={12} weight="700" color={C.faint} style={{ letterSpacing: 1 }}>
                    {(label as string).toUpperCase()}
                  </T>
                  {(list as AppNotification[]).map((n, i) => (
                    <FadeIn key={n.key} index={i}>
                      <Pressable onPress={() => open(n)} style={[styles.row, n.unread && styles.rowNew]} accessibilityRole="button" accessibilityLabel={n.title}>
                        <View style={[styles.icon, { backgroundColor: '#EEF4FF' }]}>
                          <Ionicons name={KIND_ICON[n.kind] ?? 'notifications-outline'} size={19} color={C.primary} />
                        </View>
                        <View style={{ flex: 1, gap: 3 }}>
                          <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 8 }}>
                            <T size={15} weight="700" style={{ flex: 1 }}>
                              {n.title}
                            </T>
                            <T size={11} color={C.faint}>
                              {ago(n.at)}
                            </T>
                            {n.unread ? <View style={styles.dot} /> : null}
                          </View>
                          <T size={13} color={C.body} style={{ lineHeight: 19 }}>
                            {n.body}
                          </T>
                          {n.action ? (
                            <T size={13} weight="700" color={C.primary}>
                              {n.action} ›
                            </T>
                          ) : null}
                        </View>
                      </Pressable>
                    </FadeIn>
                  ))}
                </View>
              ) : null,
            )}
          </View>
        )}

        {prefs && !forBusiness ? (
          <View style={{ gap: 8 }}>
            <T size={13} weight="700" color={C.faint}>
              WHAT TO SHOW
            </T>
            <Card style={{ paddingVertical: 4 }}>
              {(
                [
                  ['trip', 'Trip reminders', 'Countdown, memories, rating your trip'],
                  ['pay', 'Payments', 'Unpaid and confirmed bookings'],
                  ['weather', 'Weather', 'Rain on your trip days'],
                  ['social', 'Community', 'When someone finds your tip helpful'],
                ] as [keyof NotifyPrefs, string, string][]
              ).map(([k, label, sub], i) => (
                <View key={k} style={[styles.setRow, i > 0 && styles.divider]}>
                  <View style={{ flex: 1 }}>
                    <T weight="600">{label}</T>
                    <T size={13} color={C.faint}>
                      {sub}
                    </T>
                  </View>
                  <Switch value={prefs[k]} onValueChange={(v) => setPref(k, v)} trackColor={{ true: C.primary, false: C.edge }} thumbColor={C.white} />
                </View>
              ))}
            </Card>
            <T size={12} color={C.faint}>
              These show inside Romoa. Phone alerts are coming later.
            </T>
          </View>
        ) : null}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  pad: { paddingHorizontal: 20, gap: 16 },
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  markAll: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: C.soft, paddingHorizontal: 14, height: 38, borderRadius: 999 },
  row: { flexDirection: 'row', gap: 12, padding: 14, alignItems: 'flex-start', borderRadius: 18, backgroundColor: C.white, borderWidth: 1, borderColor: C.line },
  rowNew: { borderColor: C.softLine },
  setRow: { flexDirection: 'row', gap: 12, paddingHorizontal: 14, paddingVertical: 13, alignItems: 'center' },
  divider: { borderTopWidth: 1, borderTopColor: C.line },
  icon: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: C.primary, marginTop: 4 },
});

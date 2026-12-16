// The traveller page for a destination that is coming soon: photos, what it is like, key facts,
// things to do and local prices, with "Tell me when it opens" instead of stays and booking.
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { api, errorMessage, mediaUrl } from './api';
import { INTEREST, countLabel, daysUntil } from './kit';
import type { DestinationDetail } from './types';
import { C, FadeIn, PressableScale, RoundButton, Scene, T, haptic, useToast } from './ui';
import { useAsync } from './useAsync';

const GOOD: Record<string, string> = {
  families: 'Good for families',
  couples: 'Good for couples',
  solo_women: 'Good for solo women',
  friends: 'Good for friends',
  older: 'Good for older travellers',
  stepfree: 'Step-free friendly',
};

export function AlertBanner({ kind, body }: { kind: 'safety' | 'weather' | 'info'; body: string }) {
  const look = {
    safety: { bg: '#FEE2E2', ink: '#991B1B', icon: 'warning' as const, title: 'Safety alert' },
    weather: { bg: '#E0F2FE', ink: '#075985', icon: 'rainy' as const, title: 'Weather' },
    info: { bg: '#DCFCE7', ink: '#14532D', icon: 'information-circle' as const, title: 'Good to know' },
  }[kind];
  return (
    <View style={[styles.alert, { backgroundColor: look.bg }]} accessibilityRole="alert">
      <Ionicons name={look.icon} size={20} color={look.ink} />
      <View style={{ flex: 1, gap: 2 }}>
        <T size={13} weight="700" color={look.ink}>
          Romoa · {look.title}
        </T>
        <T size={13} color={look.ink}>
          {body}
        </T>
      </View>
    </View>
  );
}

export function ComingSoon({ d }: { d: DestinationDetail }) {
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const [photo, setPhoto] = useState(0);
  const [follow, setFollow] = useState({ on: !!d.followed, n: d.follow_count ?? 0 });
  const [saved, setSaved] = useState(d.saved);
  const extra = useAsync(async () => {
    const [places, local] = await Promise.all([api.places(d.slug).catch(() => []), api.local(d.slug).catch(() => null)]);
    return { todo: places.filter((p) => p.kind === 'todo'), local };
  }, [d.slug]);

  const photos = d.photos ?? [];
  const p = photos[photo];
  const days = d.opens_on ? daysUntil(d.opens_on) : null;
  const opens = d.opens_on ? new Date(`${d.opens_on}T00:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : null;
  const know = (label: string) => d.know.find((k) => k.label.toLowerCase() === label.toLowerCase())?.value;
  const rate = extra.data?.local?.usd_rate ? Math.round(1 / extra.data.local.usd_rate) : null;
  const facts = [
    ['Best time', d.best_months],
    ['Weather', know('Weather')],
    ['Currency', [extra.data?.local?.currency, rate ? `1 USD ≈ ${rate}` : null].filter(Boolean).join(' · ') || know('Currency')],
    ['Pay with', know('Pay with')],
    ['Language', know('Language')],
    ['Say hello', know('Say hello')],
    ['Plugs', know('Plugs')],
    ['Emergency', d.emergency.map((e) => e.number).filter(Boolean).join(' · ')],
  ].filter((f): f is [string, string] => !!f[1]);
  const prices = (extra.data?.local?.prices ?? []).flatMap((g) => g.rows).slice(0, 6);

  const toggleFollow = async () => {
    const on = !follow.on;
    haptic.firm();
    setFollow({ on, n: follow.n + (on ? 1 : -1) });
    try {
      const r = await api.follow(d.slug, on);
      setFollow({ on: r.followed, n: r.follow_count });
      toast(on ? `We'll tell you when ${d.name} opens` : 'OK, we won’t tell you', on ? 'ok' : 'info');
    } catch (e) {
      setFollow(follow);
      toast(errorMessage(e), 'error');
    }
  };
  const toggleSave = async () => {
    const on = !saved;
    haptic.firm();
    setSaved(on);
    try {
      await api.saveDestination(d.slug, on);
    } catch (e) {
      setSaved(!on);
      toast(errorMessage(e), 'error');
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: C.page }}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: insets.bottom + 40, gap: 22 }}>
        <Scene uri={p ? mediaUrl(p.url) : null} seed={d.slug} style={styles.hero}>
          <LinearGradient colors={['rgba(15,23,42,0)', 'rgba(15,23,42,0.62)']} style={styles.shade} />
          <View style={[styles.top, { top: insets.top + 12 }]}>
            <RoundButton icon="chevron-back" label="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
            <PressableScale onPress={toggleSave} accessibilityRole="button" accessibilityLabel={saved ? `Remove ${d.name} from saved` : `Save ${d.name}`} style={styles.round}>
              <Ionicons name={saved ? 'bookmark' : 'bookmark-outline'} size={20} color={C.primary} />
            </PressableScale>
          </View>
          {photos.length > 1 ? (
            <View style={[styles.count, { top: insets.top + 68 }]}>
              <T size={12} weight="700" color={C.white}>
                {photo + 1} / {photos.length}
              </T>
            </View>
          ) : null}
          <View style={styles.heroText}>
            <View style={styles.badge}>
              <Ionicons name="time-outline" size={14} color={C.primary} />
              <T size={12} weight="700" color={C.primary}>
                Coming soon{opens ? ` · opens ${opens}` : ''}
              </T>
            </View>
            <T size={38} weight="700" color={C.white} style={{ letterSpacing: -1.2, lineHeight: 42 }}>
              {d.name}
            </T>
            <T size={15} color="rgba(255,255,255,0.94)">
              {[d.region, d.country].filter(Boolean).join(', ')}
              {d.interests.length ? ` · ${d.interests.map((i) => INTEREST[i].label.split(' ')[0]).join(' · ')}` : ''}
            </T>
            {p?.caption || p?.credit ? (
              <T size={13} color="rgba(255,255,255,0.86)">
                {[p.caption, p.credit].filter(Boolean).join(' · ')}
              </T>
            ) : null}
          </View>
        </Scene>

        {photos.length > 1 ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: 20 }} style={{ marginTop: -8 }}>
            {photos.map((x, i) => (
              <Pressable
                key={x.id}
                onPress={() => setPhoto(i)}
                accessibilityRole="button"
                accessibilityState={{ selected: i === photo }}
                accessibilityLabel={`Photo ${i + 1}${x.caption ? `: ${x.caption}` : ''}`}
                style={[styles.thumb, i === photo ? { borderColor: C.primary } : null]}
              >
                <Scene uri={mediaUrl(x.url)} seed={d.slug} style={StyleSheet.absoluteFill} />
              </Pressable>
            ))}
          </ScrollView>
        ) : null}

        {d.alert ? (
          <View style={{ paddingHorizontal: 20 }}>
            <AlertBanner kind={d.alert.kind} body={d.alert.body} />
          </View>
        ) : null}

        <FadeIn style={{ paddingHorizontal: 20 }}>
          <View style={styles.wait}>
            <T size={17} weight="700" color="#1E3A8A">
              {days != null && days > 0 ? `Opens in ${days} ${days === 1 ? 'day' : 'days'}` : 'Opening soon'}
            </T>
            <T size={14} color="#1E3A8A">
              Romoa is getting {d.name} ready: checked places to stay, guides and local tips.{opens ? ` Bookings open on ${opens}.` : ''}
            </T>
            <PressableScale
              onPress={toggleFollow}
              accessibilityRole="button"
              accessibilityState={{ selected: follow.on }}
              style={[styles.follow, follow.on ? { backgroundColor: C.white } : null]}
            >
              <Ionicons name={follow.on ? 'checkmark' : 'notifications-outline'} size={18} color={follow.on ? C.primary : C.white} />
              <T size={16} weight="700" color={follow.on ? C.primary : C.white}>
                {follow.on ? "We'll tell you when it opens" : 'Tell me when it opens'}
              </T>
            </PressableScale>
            <T size={12} color="#1E40AF">
              {countLabel(follow.n)} {follow.n === 1 ? 'traveller is' : 'travellers are'} waiting{follow.on ? ', including you' : ''}
            </T>
          </View>
        </FadeIn>

        {d.summary ? (
          <View style={{ paddingHorizontal: 20, gap: 10 }}>
            <T size={19} weight="700">
              About {d.name}
            </T>
            <T size={15} color={C.body} style={{ lineHeight: 23 }}>
              {d.summary}
            </T>
            {d.good_for?.length ? (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                {d.good_for.map((g) => (
                  <View key={g} style={styles.chip}>
                    <T size={12} weight="700">
                      ✓ {GOOD[g] ?? g}
                    </T>
                  </View>
                ))}
              </View>
            ) : null}
          </View>
        ) : null}

        {facts.length ? (
          <View style={{ paddingHorizontal: 20, gap: 12 }}>
            <T size={19} weight="700">
              Key facts
            </T>
            <View style={styles.facts}>
              {facts.map(([l, v]) => (
                <View key={l} style={styles.fact}>
                  <T size={12} weight="600" color={C.faint}>
                    {l}
                  </T>
                  <T size={15} weight="700">
                    {v}
                  </T>
                </View>
              ))}
            </View>
            {know('Getting there') || know('Entry') ? (
              <View style={styles.box}>
                {know('Getting there') ? (
                  <View style={{ gap: 2 }}>
                    <T size={12} weight="600" color={C.faint}>
                      Getting there
                    </T>
                    <T size={14}>{know('Getting there')}</T>
                  </View>
                ) : null}
                {know('Getting there') && know('Entry') ? <View style={{ height: 1, backgroundColor: C.line }} /> : null}
                {know('Entry') ? (
                  <View style={{ gap: 2 }}>
                    <T size={12} weight="600" color={C.faint}>
                      Visa and entry
                    </T>
                    <T size={14}>{know('Entry')}</T>
                  </View>
                ) : null}
              </View>
            ) : null}
          </View>
        ) : null}

        {extra.data?.todo.length ? (
          <View style={{ gap: 12 }}>
            <T size={19} weight="700" style={{ paddingHorizontal: 20 }}>
              Things to do
            </T>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingHorizontal: 20 }}>
              {extra.data.todo.map((t) => (
                <View key={t.id} style={styles.todo}>
                  <View style={styles.todoTag}>
                    <T size={11} weight="700">
                      {t.tag || 'To do'}
                    </T>
                  </View>
                  <T size={15} weight="700">
                    {t.name}
                  </T>
                  {t.note ? (
                    <T size={12} color={C.muted}>
                      {t.note}
                    </T>
                  ) : null}
                </View>
              ))}
            </ScrollView>
          </View>
        ) : null}

        {prices.length ? (
          <View style={{ paddingHorizontal: 20, gap: 12 }}>
            <T size={19} weight="700">
              Local prices
            </T>
            <View style={[styles.box, { paddingVertical: 4, gap: 0 }]}>
              {prices.map((r, i) => (
                <View key={`${r.item}${i}`} style={[styles.price, i ? { borderTopWidth: 1, borderTopColor: C.line } : null]}>
                  <T size={14} color={C.body} style={{ flex: 1 }}>
                    {r.item}
                  </T>
                  <T size={14} weight="700">
                    {extra.data?.local?.currency} {r.low === r.high ? r.low.toLocaleString('en-US') : `${r.low.toLocaleString('en-US')}–${r.high.toLocaleString('en-US')}`}
                  </T>
                </View>
              ))}
            </View>
          </View>
        ) : null}

        <View style={{ paddingHorizontal: 20 }}>
          <View style={styles.joining}>
            <View style={styles.joinIcon}>
              <Ionicons name="business-outline" size={22} color={C.primary} />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <T size={15} weight="700">
                Places are joining now
              </T>
              <T size={13} color={C.muted}>
                Stays, guides and restaurants show here once Romoa has checked them.
              </T>
            </View>
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { height: 400, borderBottomLeftRadius: 32, borderBottomRightRadius: 32 },
  shade: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 240 },
  top: { position: 'absolute', left: 20, right: 20, flexDirection: 'row', justifyContent: 'space-between' },
  round: { width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(255,255,255,0.92)', alignItems: 'center', justifyContent: 'center' },
  count: { position: 'absolute', right: 20, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 10, backgroundColor: 'rgba(15,23,42,0.45)' },
  heroText: { position: 'absolute', left: 24, right: 24, bottom: 24, gap: 8 },
  badge: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 12, backgroundColor: C.white },
  thumb: { width: 64, height: 64, borderRadius: 14, overflow: 'hidden', borderWidth: 3, borderColor: 'transparent' },
  alert: { flexDirection: 'row', gap: 10, padding: 14, borderRadius: 18 },
  wait: { padding: 18, borderRadius: 22, backgroundColor: C.soft, gap: 12 },
  follow: { minHeight: 54, borderRadius: 16, backgroundColor: C.primary, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  chip: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 11, backgroundColor: C.white, borderWidth: 1, borderColor: C.line },
  facts: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  fact: { width: '47%', flexGrow: 1, padding: 12, borderRadius: 16, backgroundColor: C.white, borderWidth: 1, borderColor: C.line, gap: 2 },
  box: { padding: 14, borderRadius: 16, backgroundColor: C.white, borderWidth: 1, borderColor: C.line, gap: 8 },
  todo: { width: 180, padding: 14, borderRadius: 20, backgroundColor: C.white, borderWidth: 1, borderColor: C.line, gap: 6 },
  todoTag: { alignSelf: 'flex-start', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8, backgroundColor: C.soft },
  price: { flexDirection: 'row', gap: 10, paddingVertical: 12 },
  joining: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16, borderRadius: 20, backgroundColor: C.white, borderWidth: 1.5, borderStyle: 'dashed', borderColor: C.edge },
  joinIcon: { width: 48, height: 48, borderRadius: 16, backgroundColor: C.soft, alignItems: 'center', justifyContent: 'center' },
});

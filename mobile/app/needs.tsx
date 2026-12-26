// "What matters to you?": who's coming, what you love, your budget, your must-haves and everything else
// from Romoa's needs list. Explore, Find my place and every fit score use these.
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Platform, ScrollView, StyleSheet, View, type ViewStyle } from 'react-native';

import { api, errorMessage } from '../src/api';
import { useAuth } from '../src/auth';
import { dialog } from '../src/dialog';
import { NEED_SECTIONS, type NeedOption, TOP_NEEDS, WHO, needMet, needOption, useMyNeeds } from '../src/needs';
import { Brand, ChoiceChip, Page, PrimaryButton, Sub, Title } from '../src/onboarding';
import type { Budget, Interest, Need } from '../src/types';
import { C, Chip, FadeIn, type IconName, PressableScale, T, haptic, smooth } from '../src/ui';
import { useAsync } from '../src/useAsync';

const LOVES: { key: Interest; label: string; icon: IconName }[] = [
  { key: 'beach', label: 'Beaches', icon: 'sunny-outline' },
  { key: 'nature', label: 'Nature', icon: 'earth-outline' },
  { key: 'adventure', label: 'Adventure', icon: 'compass-outline' },
  { key: 'culture', label: 'Culture & history', icon: 'library-outline' },
  { key: 'night', label: 'Nightlife', icon: 'musical-notes-outline' },
  { key: 'spa', label: 'Spa & wellness', icon: 'flower-outline' },
];

const BUDGETS: { key: Budget; label: string; sub: string }[] = [
  { key: 'low', label: 'Budget', sub: 'Under $50 a day' },
  { key: 'mid', label: 'Mid-range', sub: '$50–120 a day' },
  { key: 'high', label: 'Luxury', sub: 'Comfort first' },
];

// Stay needs from the profile that no option here covers (kept as they are when saving).
const KEEP_STAY: Need[] = ['photo', 'gluten', 'pets'];

function flip<K extends string>(list: K[], key: K): K[] {
  return list.includes(key) ? list.filter((k) => k !== key) : [...list, key];
}

export default function Needs() {
  const { user, updateProfile } = useAuth();
  const [saved, savePicks] = useMyNeeds(user?.needs ?? []);
  const [picks, setPicksRaw] = useState<string[]>(saved);
  const [touched, setTouched] = useState(false);
  // Saved picks load from the phone a moment after opening: take them in until the traveller taps something.
  useEffect(() => {
    if (!touched) setPicksRaw(saved);
  }, [saved]); // eslint-disable-line react-hooks/exhaustive-deps
  const setPicks = (fn: (p: string[]) => string[]) => {
    setTouched(true);
    setPicksRaw(fn);
  };
  const [loves, setLoves] = useState<Interest[]>(user?.interests ?? []);
  const [budget, setBudget] = useState<Budget>(user?.budget ?? 'mid');
  const [open, setOpen] = useState<string[]>(['family']);
  const [busy, setBusy] = useState(false);
  const places = useAsync(() => api.destinations(), [user?.id]);

  const toggle = (key: string) => {
    haptic.select();
    setPicks((p) => flip(p, key));
  };
  const whoOn = WHO.find((w) => w.keys.every((k) => picks.includes(k)))?.key ?? null;
  const pickWho = (key: string) => {
    smooth();
    haptic.select();
    const allWho = WHO.flatMap((w) => w.keys);
    const chosen = WHO.find((w) => w.key === key);
    setPicks((p) => {
      const rest = p.filter((k) => !allWho.includes(k));
      return whoOn === key || !chosen ? rest : [...rest, ...chosen.keys];
    });
  };

  // Live preview: the places that meet most of what's picked.
  const preview = useMemo(() => {
    const opts = picks.map(needOption).filter((o): o is NeedOption => !!o);
    const all = places.data ?? [];
    if (!opts.length || !all.length) return null;
    const scored = all.map((d) => ({ d, n: opts.filter((o) => needMet(d, o)).length })).sort((a, b) => b.n - a.n);
    return { full: scored.filter((x) => x.n === opts.length).length, top: scored.slice(0, 3), total: opts.length };
  }, [picks, places.data]);

  const picked = picks.length + loves.length;
  // After sign-up this is the only screen, so go Home; opened from Profile, go back there.
  const done = () => (router.canGoBack() ? router.back() : router.replace('/'));

  const save = async () => {
    setBusy(true);
    try {
      const stay = new Set<Need>((user?.needs ?? []).filter((n) => KEEP_STAY.includes(n)));
      for (const k of picks) {
        const o = needOption(k);
        if (o?.stay) stay.add(o.stay);
      }
      await updateProfile({ interests: loves, needs: [...stay], budget });
      savePicks(picks);
      done();
    } catch (e) {
      dialog('Could not save', errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const sectionCount = (keys: string[]) => keys.filter((k) => picks.includes(k)).length;

  return (
    <Page
      gap={22}
      footer={
        <>
          <PrimaryButton title={picked ? `Save · ${picked} picked` : 'Save'} loading={busy} onPress={save} />
          <T size={13} color={C.muted} style={{ textAlign: 'center' }}>
            Change these anytime in Profile or on Explore.
          </T>
        </>
      }
    >
      <View style={styles.top}>
        <Brand word={20} />
        <PressableScale onPress={done} accessibilityRole="button" accessibilityLabel="Skip for now" style={styles.skip}>
          <T size={15} weight="600" color={C.muted}>
            Skip
          </T>
        </PressableScale>
      </View>

      <FadeIn style={{ gap: 6 }}>
        <Title>What matters to you?</Title>
        <Sub>Pick what fits you. Romoa puts the places that match most or all of it first, and shows how well each one fits.</Sub>
      </FadeIn>

      {/* Live preview */}
      {preview ? (
        <FadeIn style={styles.preview}>
          <Ionicons name="sparkles" size={18} color={C.primary} />
          <View style={{ flex: 1, gap: 2 }}>
            <T size={13} weight="700" color="#1E3A8A">
              {preview.full ? `${preview.full} ${preview.full === 1 ? 'place has' : 'places have'} everything you picked` : 'Best matches so far'}
            </T>
            <T size={12} color="#1E3A8A" lines={1}>
              {preview.top.map((x) => `${x.d.name} ${x.n}/${preview.total}`).join(' · ')}
            </T>
          </View>
        </FadeIn>
      ) : null}

      {/* Who's coming */}
      <FadeIn index={1} style={{ gap: 10 }}>
        <Heading title="Who's coming?" />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingHorizontal: 24 }} style={{ marginHorizontal: -24 }}>
          {WHO.map((w) => {
            const on = whoOn === w.key;
            return (
              <PressableScale
                key={w.key}
                onPress={() => pickWho(w.key)}
                accessibilityRole="radio"
                accessibilityState={{ selected: on }}
                accessibilityLabel={w.label}
                style={[styles.who, on ? styles.whoOn : null]}
              >
                <T size={26}>{w.emoji}</T>
                <T size={13} weight="700" color={on ? C.white : C.ink} style={{ textAlign: 'center' }}>
                  {w.label}
                </T>
              </PressableScale>
            );
          })}
        </ScrollView>
      </FadeIn>

      {/* Moods */}
      <FadeIn index={2} style={{ gap: 10 }}>
        <Heading title="I travel for" />
        <View style={styles.wrap}>
          {LOVES.map((c) => (
            <ChoiceChip key={c.key} label={c.label} icon={c.icon} on={loves.includes(c.key)} onPress={() => setLoves((l) => flip(l, c.key))} />
          ))}
        </View>
      </FadeIn>

      {/* Budget */}
      <FadeIn index={3} style={{ gap: 10 }}>
        <Heading title="My budget" />
        <View style={styles.segment} accessibilityRole="radiogroup">
          {BUDGETS.map((b) => {
            const on = budget === b.key;
            return (
              <PressableScale
                key={b.key}
                onPress={() => setBudget(b.key)}
                accessibilityRole="radio"
                accessibilityState={{ selected: on }}
                outerStyle={{ flex: 1 }}
                style={[styles.segmentItem, on ? [styles.segmentOn, segmentShadow] : null]}
              >
                <T size={14} weight="700" color={on ? C.primary : C.muted}>
                  {b.label}
                </T>
                <T size={11} color={on ? C.primary : C.faint}>
                  {b.sub}
                </T>
              </PressableScale>
            );
          })}
        </View>
        <View style={styles.wrap}>
          {[
            ['budget', 'Budget friendly'],
            ['premium', 'Premium'],
            ['free', 'Free attractions'],
          ].map(([k, label]) => (
            <Chip key={k} small label={label} on={picks.includes(k)} onPress={() => toggle(k)} />
          ))}
        </View>
      </FadeIn>

      {/* Must-haves */}
      <FadeIn index={4} style={{ gap: 10 }}>
        <Heading title="Must-haves" tag="Most chosen" />
        <View style={styles.wrap}>
          {TOP_NEEDS.filter((n) => n.key !== 'budget').map((n) => (
            <Chip key={n.key} tone="amber" label={`${n.emoji} ${n.label}`} on={picks.includes(n.key)} onPress={() => toggle(n.key)} />
          ))}
        </View>
      </FadeIn>

      {/* Everything else */}
      <FadeIn index={5} style={{ gap: 10 }}>
        <Heading title="More about you" tag="Optional" />
        <View style={{ gap: 10 }}>
          {NEED_SECTIONS.map((sec) => {
            const isOpen = open.includes(sec.key);
            const n = sectionCount(sec.items.map((i) => i.key));
            return (
              <View key={sec.key} style={styles.section}>
                <PressableScale
                  onPress={() => {
                    smooth();
                    setOpen((o) => flip(o, sec.key));
                  }}
                  accessibilityRole="button"
                  accessibilityState={{ expanded: isOpen }}
                  accessibilityLabel={`${sec.title}${n ? `, ${n} picked` : ''}`}
                  style={styles.sectionHead}
                >
                  <View style={styles.sectionIcon}>
                    <T size={20}>{sec.emoji}</T>
                  </View>
                  <View style={{ flex: 1 }}>
                    <T size={15} weight="700">
                      {sec.title}
                    </T>
                    <T size={12} color={C.muted}>
                      {sec.hint}
                    </T>
                  </View>
                  {n ? (
                    <View style={styles.count}>
                      <T size={12} weight="700" color={C.white}>
                        {n}
                      </T>
                    </View>
                  ) : null}
                  <Ionicons name={isOpen ? 'chevron-up' : 'chevron-down'} size={18} color={C.muted} />
                </PressableScale>
                {isOpen ? (
                  <View style={[styles.wrap, { paddingHorizontal: 14, paddingBottom: 14 }]}>
                    {sec.items.map((it) => (
                      <Chip key={it.key} small label={`${it.emoji} ${it.label}`} on={picks.includes(it.key)} onPress={() => toggle(it.key)} />
                    ))}
                  </View>
                ) : null}
              </View>
            );
          })}
        </View>
      </FadeIn>
    </Page>
  );
}

function Heading({ title, tag }: { title: string; tag?: string }) {
  return (
    <View style={styles.between}>
      <T size={12} weight="700" color={C.muted} style={{ letterSpacing: 0.6 }}>
        {title.toUpperCase()}
      </T>
      {tag ? (
        <View style={styles.tag}>
          <T size={11} weight="700" color={C.amberInk}>
            {tag}
          </T>
        </View>
      ) : null}
    </View>
  );
}

const segmentShadow = Platform.select<ViewStyle>({
  ios: { shadowColor: C.ink, shadowOpacity: 0.12, shadowRadius: 3, shadowOffset: { width: 0, height: 2 } },
  default: { elevation: 2 },
}) as ViewStyle;

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  skip: { height: 44, paddingHorizontal: 16, borderRadius: 22, borderWidth: 1, borderColor: C.line, backgroundColor: C.white, justifyContent: 'center' },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  tag: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8, backgroundColor: C.amberSoft },
  preview: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14, borderRadius: 18, backgroundColor: C.soft },
  who: { width: 104, minHeight: 96, padding: 12, borderRadius: 20, backgroundColor: C.white, borderWidth: 1, borderColor: C.line, alignItems: 'center', justifyContent: 'center', gap: 6 },
  whoOn: { backgroundColor: C.primary, borderColor: C.primary },
  segment: { flexDirection: 'row', gap: 4, padding: 4, borderRadius: 14, backgroundColor: C.line },
  segmentItem: { minHeight: 52, borderRadius: 11, alignItems: 'center', justifyContent: 'center', gap: 1 },
  segmentOn: { backgroundColor: C.white },
  section: { borderRadius: 20, backgroundColor: C.white, borderWidth: 1, borderColor: C.line, overflow: 'hidden' },
  sectionHead: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, minHeight: 64 },
  sectionIcon: { width: 40, height: 40, borderRadius: 13, backgroundColor: C.page, alignItems: 'center', justifyContent: 'center' },
  count: { minWidth: 24, height: 24, paddingHorizontal: 7, borderRadius: 12, backgroundColor: C.primary, alignItems: 'center', justifyContent: 'center' },
});

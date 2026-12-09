import { router } from 'expo-router';
import { useState } from 'react';
import { Platform, StyleSheet, View, type ViewStyle } from 'react-native';

import { errorMessage } from '../src/api';
import { useAuth } from '../src/auth';
import { Brand, ChoiceChip, Page, PrimaryButton, Sub, Title } from '../src/onboarding';
import type { Budget, Interest, Need } from '../src/types';
import { C, FadeIn, type IconName, PressableScale, T } from '../src/ui';
import { dialog } from '../src/dialog';

const LOVES: { key: Interest; label: string; icon: IconName }[] = [
  { key: 'beach', label: 'Beaches', icon: 'sunny-outline' },
  { key: 'nature', label: 'Nature', icon: 'earth-outline' },
  { key: 'adventure', label: 'Adventure', icon: 'compass-outline' },
  { key: 'culture', label: 'Culture & history', icon: 'library-outline' },
  { key: 'night', label: 'Nightlife', icon: 'musical-notes-outline' },
  { key: 'spa', label: 'Spa & wellness', icon: 'flower-outline' },
];

const NEED_CHIPS: { key: Need; label: string; icon: IconName }[] = [
  { key: 'photo', label: 'Photo spots', icon: 'camera-outline' },
  { key: 'kids', label: 'Travelling with kids', icon: 'happy-outline' },
  { key: 'halal', label: 'Halal food', icon: 'restaurant-outline' },
  { key: 'stepfree', label: 'Step-free access', icon: 'accessibility-outline' },
  { key: 'solo', label: 'Solo woman', icon: 'woman-outline' },
  { key: 'quiet', label: 'Quiet & calm', icon: 'moon-outline' },
  { key: 'vegan', label: 'Vegan', icon: 'leaf-outline' },
  { key: 'gluten', label: 'Gluten-free', icon: 'nutrition-outline' },
  { key: 'pets', label: 'Pet-friendly', icon: 'paw-outline' },
];

const BUDGETS: { key: Budget; label: string }[] = [
  { key: 'low', label: 'Budget' },
  { key: 'mid', label: 'Mid-range' },
  { key: 'high', label: 'Luxury' },
];

function toggle<K extends string>(list: K[], key: K): K[] {
  return list.includes(key) ? list.filter((k) => k !== key) : [...list, key];
}

export default function Needs() {
  const { user, updateProfile } = useAuth();
  const [loves, setLoves] = useState<Interest[]>(user?.interests ?? []);
  const [needs, setNeeds] = useState<Need[]>(user?.needs ?? []);
  const [budget, setBudget] = useState<Budget>(user?.budget ?? 'mid');
  const [busy, setBusy] = useState(false);

  const picked = loves.length + needs.length;
  // After sign-up this is the only screen, so go Home; opened from Profile, go back there.
  const done = () => (router.canGoBack() ? router.back() : router.replace('/'));

  const save = async () => {
    setBusy(true);
    try {
      await updateProfile({ interests: loves, needs, budget });
      done();
    } catch (e) {
      dialog('Could not save', errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Page
      gap={18}
      footer={
        <>
          <PrimaryButton title={picked ? `Continue with ${picked} picked` : 'Continue'} loading={busy} onPress={save} />
          <T size={13} color={C.muted} style={{ textAlign: 'center' }}>
            You can change these anytime in Profile.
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
        <Title>Make every trip yours</Title>
        <Sub>Tell us what you love and what you need, and we'll shape your trip around it.</Sub>
      </FadeIn>

      <FadeIn index={1} style={{ gap: 10 }}>
        <T size={12} weight="700" color={C.muted} style={{ letterSpacing: 0.6 }}>
          I TRAVEL FOR
        </T>
        <View style={styles.wrap}>
          {LOVES.map((c) => (
            <ChoiceChip key={c.key} label={c.label} icon={c.icon} on={loves.includes(c.key)} onPress={() => setLoves((l) => toggle(l, c.key))} />
          ))}
        </View>
      </FadeIn>

      <FadeIn index={2} style={{ gap: 10 }}>
        <View style={styles.between}>
          <T size={12} weight="700" color={C.muted} style={{ letterSpacing: 0.6 }}>
            I NEED
          </T>
          <View style={styles.fitTag}>
            <T size={11} weight="700" color={C.amberInk}>
              Used for your Fit For Me score
            </T>
          </View>
        </View>
        <View style={styles.wrap}>
          {NEED_CHIPS.map((c) => (
            <ChoiceChip key={c.key} label={c.label} icon={c.icon} on={needs.includes(c.key)} onPress={() => setNeeds((l) => toggle(l, c.key))} />
          ))}
        </View>
      </FadeIn>

      <FadeIn index={3} style={{ gap: 10 }}>
        <T size={12} weight="700" color={C.muted} style={{ letterSpacing: 0.6 }}>
          MY BUDGET
        </T>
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
              </PressableScale>
            );
          })}
        </View>
      </FadeIn>
    </Page>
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
  fitTag: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8, backgroundColor: C.amberSoft },
  segment: { flexDirection: 'row', gap: 4, padding: 4, borderRadius: 14, backgroundColor: C.line },
  segmentItem: { height: 40, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  segmentOn: { backgroundColor: C.white },
});

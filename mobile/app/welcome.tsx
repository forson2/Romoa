import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useState } from 'react';
import { Platform, StyleSheet, Text, View, type ViewStyle, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Brand, PrimaryButton } from '../src/onboarding';
import { C, FadeIn, PressableScale, T } from '../src/ui';
import { WelcomePhone, WelcomeText, useWelcomeSlides } from '../src/WelcomeSlides';
import { dialog } from '../src/dialog';

const legal = () => dialog('Terms and Privacy Policy', 'They will be published here before Romoa launches.');
const soon = (name: string) => dialog(`${name} sign-in is coming soon`, 'For now, please use your email and a password.');

/** How far the phone tucks under the white card. */
const TUCK = 30;
const BRAND = 34;

export default function Welcome() {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const slides = useWelcomeSlides(width - 48);
  const [topH, setTopH] = useState(0);

  const top = insets.top + 16;
  const phoneH = Math.min(420, topH - top - BRAND - 16 + TUCK);

  return (
    <View style={{ flex: 1, backgroundColor: C.page }}>
      <LinearGradient colors={['#BFDBFE', '#DBEAFE', '#EFF6FF', C.page]} locations={[0, 0.45, 0.8, 1]} style={[StyleSheet.absoluteFill, { bottom: '35%' }]} />

      <View style={{ flex: 1, paddingTop: top, paddingHorizontal: 24 }} onLayout={(e) => setTopH(e.nativeEvent.layout.height)}>
        <FadeIn>
          <Brand />
        </FadeIn>
        {phoneH >= 140 ? (
          <FadeIn index={1} style={{ alignItems: 'center', marginTop: 16 }}>
            <WelcomePhone slides={slides} height={phoneH} />
          </FadeIn>
        ) : null}
      </View>

      <View style={[styles.sheet, { paddingBottom: insets.bottom + 16 }]}>
        <FadeIn index={2}>
          <WelcomeText slides={slides} />
        </FadeIn>
        <FadeIn index={3} style={{ gap: 12 }}>
          <PrimaryButton title="Create an account" onPress={() => router.push('/sign-up')} />
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <PressableScale
              onPress={() => router.push('/log-in')}
              accessibilityRole="button"
              accessibilityLabel="Log in"
              outerStyle={{ flex: 1 }}
              style={[styles.square, styles.light, { width: '100%' }]}
            >
              <T size={16} weight="700">
                Log in
              </T>
            </PressableScale>
            <PressableScale onPress={() => soon('Google')} accessibilityRole="button" accessibilityLabel="Continue with Google" style={[styles.square, styles.light]}>
              <Ionicons name="logo-google" size={19} color="#4285F4" />
            </PressableScale>
            <PressableScale onPress={() => soon('Apple')} accessibilityRole="button" accessibilityLabel="Continue with Apple" style={[styles.square, styles.dark]}>
              <Ionicons name="logo-apple" size={20} color={C.white} />
            </PressableScale>
          </View>
        </FadeIn>
        <FadeIn index={4}>
          <T size={12} color={C.faint} style={{ textAlign: 'center', lineHeight: 18 }}>
            Run a stay or a service?{' '}
            <Text
              style={{ color: C.primary, fontWeight: '700', textDecorationLine: 'underline' }}
              onPress={() => router.push({ pathname: '/sign-up', params: { type: 'business' } })}
              accessibilityRole="link"
            >
              List it free
            </Text>
            {'\n'}By continuing you agree to our{' '}
            <Text style={{ color: C.primary, textDecorationLine: 'underline' }} onPress={legal} accessibilityRole="link">
              Terms
            </Text>{' '}
            and{' '}
            <Text style={{ color: C.primary, textDecorationLine: 'underline' }} onPress={legal} accessibilityRole="link">
              Privacy
            </Text>
            .
          </T>
        </FadeIn>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  sheet: {
    marginTop: -TUCK,
    paddingTop: 24,
    paddingHorizontal: 24,
    gap: 14,
    backgroundColor: C.white,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    ...(Platform.select<ViewStyle>({
      ios: { shadowColor: C.ink, shadowOpacity: 0.1, shadowRadius: 18, shadowOffset: { width: 0, height: -8 } },
      default: { elevation: 16 },
    }) as ViewStyle),
  },
  square: { width: 54, height: 52, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  light: { borderWidth: 1.5, borderColor: C.edge, backgroundColor: C.white },
  dark: { backgroundColor: C.ink },
});

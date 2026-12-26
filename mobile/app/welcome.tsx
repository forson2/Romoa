import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import { dialog } from '../src/dialog';
import { DrawPath } from '../src/Draw';
import { FontFamily } from '../src/fonts';
import { MarkTile } from '../src/Mark';
import { FadeIn, PressableScale, T } from '../src/ui';

// Colours from the Welcome board.
const W = { page: '#F5F8FF', ink: '#0B1B3A', body: '#33415C', muted: '#5B6880', blue: '#2563EB', line: '#D9E3F2', sun: '#FFC83D' };

const soon = (name: string) => dialog(`${name} sign-in is coming soon`, 'For now, please use your email and a password.');

// The one-line drawing: someone resting on a sun lounger by a palm, a cold drink, the sun, birds and a little boat.
const SUN_RAYS = 'M280.9 90.3L287.4 93.0M266.3 104.9L269.0 111.4M245.7 104.9L243.0 111.4M231.1 90.3L224.6 93.0M231.1 69.7L224.6 67.0M245.7 55.1L243.0 48.6M266.3 55.1L269.0 48.6M280.9 69.7L287.4 67.0';
const SCENE =
  'M14 176H92C92 146 98 114 112 84c-20-14-42-12-58 2c18-6 38-6 58-2c-6-20-22-32-42-34c18 6 32 18 42 34c10-18 28-26 48-24c-18 6-34 16-48 24c18-2 36 6 46 20c-14-8-30-12-46-20C104 116 100 146 100 176H222c16 0 24-16 46-16H306M262 176c8-5 16-5 24 0s16 5 22 1M126 144l16 22h72M146 166l-4 10M208 166l4 10M127 126a9 9 0 1 0 0.1 0M138 143c5-6 7-13 5-20l-7-2M134 143l12 18M146 161c12-12 24-16 32-16s20 10 34 14M150 163h60M186 58q4-5 8 0q4-5 8 0M206 48q3-4 6 0q3-4 6 0M274 158h18l-3 5h-12zM283 156V142l8 13h-8M110 176l-2-13h11l-2 13zM113 163l4-9 4-1M40 190h6M74 196h4M146 192h6M190 196h4M236 192h5';

export default function Welcome() {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const artW = Math.min(width - 48, 380);
  const artH = (artW * 220) / 320;
  const roomy = height > 700;

  return (
    <FontFamily.Provider value="jakarta">
      <ScrollView style={{ flex: 1, backgroundColor: W.page }} contentContainerStyle={{ flexGrow: 1, paddingTop: insets.top + 16, paddingBottom: insets.bottom + 20, paddingHorizontal: 24 }} bounces={false}>
        <View style={styles.head}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <MarkTile size={34} />
            <FadeIn delay={250}>
              <T size={22} weight="800" color={W.ink} style={{ letterSpacing: -0.7 }}>
                romoa
              </T>
            </FadeIn>
          </View>
          <FadeIn delay={250}>
            <T size={12} weight="700" color={W.muted} style={{ letterSpacing: 1.6 }}>
              24 PLACES
            </T>
          </FadeIn>
        </View>

        <View style={{ flex: 1, justifyContent: 'center', paddingVertical: roomy ? 28 : 12 }}>
          <FadeIn delay={200} style={{ alignItems: 'center' }}>
            <Svg width={artW} height={artH} viewBox="0 0 320 220" accessibilityLabel="A drawing of someone resting on a sun lounger by a palm, under the sun">
              <Path d="M236 80a20 20 0 1 0 40 0a20 20 0 1 0 -40 0z" fill={W.sun} />
              <DrawPath d={SUN_RAYS} stroke={W.sun} strokeWidth={2.4} strokeLinecap="round" length={120} delay={1500} duration={600} />
              <DrawPath d={SCENE} stroke={W.ink} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" length={1400} delay={300} duration={1900} />
            </Svg>
          </FadeIn>
        </View>

        <View style={{ gap: 12 }}>
          <FadeIn delay={380} rise={24}>
            <T size={30} weight="800" color={W.ink} style={{ lineHeight: 34, letterSpacing: -1 }}>
              Travel like you{'\n'}already know the place.
            </T>
          </FadeIn>
          <FadeIn delay={450} rise={24}>
            <T size={16} color={W.body} style={{ lineHeight: 24, marginBottom: 8 }}>
              Stays, local tips, prices and phrases for where you’re going, matched to what you need.
            </T>
          </FadeIn>
          <FadeIn delay={520} rise={24}>
            <PressableScale onPress={() => router.push('/sign-up')} accessibilityRole="button" style={styles.primary} scaleTo={0.97}>
              <T size={16} weight="700" color="#FFFFFF">
                Get started
              </T>
              <Ionicons name="arrow-forward" size={18} color="#FFFFFF" />
            </PressableScale>
          </FadeIn>
          <FadeIn delay={580} rise={24}>
            <PressableScale onPress={() => router.push('/log-in')} accessibilityRole="button" style={styles.outline} scaleTo={0.97}>
              <T size={16} weight="700" color={W.ink}>
                I have an account
              </T>
            </PressableScale>
          </FadeIn>
          <FadeIn delay={640} rise={24} style={{ flexDirection: 'row', gap: 10 }}>
            <PressableScale onPress={() => soon('Google')} accessibilityRole="button" accessibilityLabel="Google sign-in, coming soon" outerStyle={{ flex: 1 }} style={styles.soon}>
              <T size={14} weight="600" color={W.body}>
                Google · soon
              </T>
            </PressableScale>
            <PressableScale onPress={() => soon('Apple')} accessibilityRole="button" accessibilityLabel="Apple sign-in, coming soon" outerStyle={{ flex: 1 }} style={styles.soon}>
              <T size={14} weight="600" color={W.body}>
                Apple · soon
              </T>
            </PressableScale>
          </FadeIn>
          <FadeIn delay={700}>
            <Text style={styles.biz}>
              Run a stay?{' '}
              <Text style={{ color: W.blue, fontWeight: '700' }} onPress={() => router.push({ pathname: '/sign-up', params: { type: 'business' } })} accessibilityRole="link">
                List it free
              </Text>
            </Text>
          </FadeIn>
        </View>
      </ScrollView>
    </FontFamily.Provider>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  primary: { height: 56, borderRadius: 16, backgroundColor: W.blue, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  outline: { height: 54, borderRadius: 16, borderWidth: 1.5, borderColor: W.ink, alignItems: 'center', justifyContent: 'center' },
  soon: { height: 48, borderRadius: 14, borderWidth: 1, borderColor: W.line, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center', width: '100%' },
  biz: { textAlign: 'center', fontSize: 13, color: W.muted, marginTop: 4 },
});

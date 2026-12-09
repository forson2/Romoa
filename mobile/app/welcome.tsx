import { router } from 'expo-router';
import { Text, View } from 'react-native';

import { Brand, OutlineButton, Page, PrimaryButton, SocialRow } from '../src/onboarding';
import { C, FadeIn, PressableScale, T } from '../src/ui';
import { WelcomeCarousel } from '../src/WelcomeSlides';
import { dialog } from '../src/dialog';

const legal = () => dialog('Terms and Privacy Policy', 'They will be published here before Romoa launches.');

export default function Welcome() {
  return (
    <Page
      gap={18}
      footer={
        <FadeIn index={4} style={{ alignItems: 'center', gap: 6 }}>
          <PressableScale
            onPress={() => router.push({ pathname: '/sign-up', params: { type: 'business' } })}
            accessibilityRole="link"
            style={{ minHeight: 32, justifyContent: 'center' }}
          >
            <T size={14} weight="600" color={C.primary}>
              Own a stay or service? List it free
            </T>
          </PressableScale>
          <T size={12} color="#64748B" style={{ textAlign: 'center', lineHeight: 17 }}>
            By continuing you agree to our{' '}
            <Text style={{ color: C.primary }} onPress={legal} accessibilityRole="link">
              Terms
            </Text>{' '}
            and{' '}
            <Text style={{ color: C.primary }} onPress={legal} accessibilityRole="link">
              Privacy Policy
            </Text>
            .
          </T>
        </FadeIn>
      }
    >
      <FadeIn>
        <Brand />
      </FadeIn>
      <FadeIn index={1}>
        <WelcomeCarousel />
      </FadeIn>
      <FadeIn index={2} style={{ gap: 12 }}>
        <PrimaryButton title="Create account" onPress={() => router.push('/sign-up')} />
        <OutlineButton title="Log in" onPress={() => router.push('/log-in')} />
      </FadeIn>
      <FadeIn index={3}>
        <View>
          <SocialRow />
        </View>
      </FadeIn>
    </Page>
  );
}

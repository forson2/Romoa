import { Stack, router, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { AuthProvider, useAuth } from '../src/auth';
import { DialogHost } from '../src/dialog';
import { guardDoubleTaps } from '../src/nav';
import { Splash } from '../src/Splash';
import { TripsProvider } from '../src/trips';
import { C, ToastProvider } from '../src/ui';
import { useAppFonts } from '../src/fonts';

guardDoubleTaps();

// Screens you can see without an account. Everything else needs you signed in.
const PUBLIC = ['welcome', 'sign-up', 'log-in', 'forgot-password', 'admin-check'];
// A business account only uses the business side; a traveller account only the traveller side.
const BUSINESS_ONLY = ['business', 'business-start', 'business-profile', 'business-dispute', 'business-tools'];
const SHARED = ['chat', 'verify-email', 'edit-profile', 'help', 'notifications', 'romoa'];
// An admin account only opens the admin section, and nobody else can.
const ADMIN_ONLY = ['admin', 'admin-business', 'admin-booking', 'admin-dispute', 'admin-help', 'admin-person', 'admin-destination'];

type Place = '/welcome' | '/verify-email' | '/' | '/business' | '/admin';

/** Replace the whole history with one screen, so Back can't return to sign-up screens. */
function reset(path: Place) {
  if (router.canDismiss()) router.dismissAll();
  router.replace(path);
}

/** Where this account should be instead of the current screen, or null when it's already in the right place. */
function rightPlace(user: { role: string; email_verified: boolean } | null, first: string | undefined): Place | null {
  const isPublic = !!first && PUBLIC.includes(first);
  const business = user?.role === 'business';
  if (!user) return isPublic ? null : '/welcome';
  if (user.role === 'admin') return first && ADMIN_ONLY.includes(first) ? null : '/admin';
  if (first && ADMIN_ONLY.includes(first)) return business ? '/business' : '/';
  // Signed up (or logged in) but the email code isn't done yet: step 3 comes first.
  if (!user.email_verified) return first === 'verify-email' ? null : '/verify-email';
  if (isPublic) return business ? '/business' : '/';
  if (business && first && !BUSINESS_ONLY.includes(first) && !SHARED.includes(first)) return '/business';
  if (!business && first && BUSINESS_ONLY.includes(first)) return '/';
  return null;
}

function Root() {
  const { ready: authReady, user } = useAuth();
  const fontsReady = useAppFonts();
  const ready = authReady && fontsReady;
  const segments = useSegments();
  const [splash, setSplash] = useState(true);
  const first = segments[0] as string | undefined;
  const go = ready ? rightPlace(user, first) : null;

  useEffect(() => {
    if (go) reset(go);
  }, [go]);

  const hideSplash = useCallback(() => setSplash(false), []);

  return (
    <View style={{ flex: 1, backgroundColor: C.page }}>
      <StatusBar style={splash ? 'light' : 'dark'} />
      <Stack screenOptions={{ headerShown: false, animation: 'slide_from_right', contentStyle: { backgroundColor: C.page } }}>
        <Stack.Screen name="(tabs)" options={{ animation: 'fade' }} />
        <Stack.Screen name="business" options={{ animation: 'fade' }} />
        <Stack.Screen name="admin" options={{ animation: 'fade' }} />
        <Stack.Screen name="admin-check" options={{ gestureEnabled: false }} />
        <Stack.Screen name="welcome" options={{ animation: 'fade' }} />
        <Stack.Screen name="sign-up" />
        <Stack.Screen name="log-in" />
        <Stack.Screen name="forgot-password" />
        <Stack.Screen name="verify-email" options={{ gestureEnabled: false }} />
        <Stack.Screen name="needs" options={{ animation: 'fade', gestureEnabled: false }} />
        <Stack.Screen name="trip/new" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
      </Stack>
      {splash ? <Splash ready={ready && go === null} onDone={hideSplash} /> : null}
    </View>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <AuthProvider>
        <TripsProvider>
          <ToastProvider>
            <Root />
            <DialogHost />
          </ToastProvider>
        </TripsProvider>
      </AuthProvider>
    </SafeAreaProvider>
  );
}

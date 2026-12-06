import { Stack, router, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { AuthProvider, useAuth } from '../src/auth';
import { Splash } from '../src/Splash';
import { TripsProvider } from '../src/trips';
import { C, ToastProvider } from '../src/ui';

// Screens you can see without an account. Everything else needs you signed in.
const PUBLIC = ['welcome', 'sign-up', 'log-in'];

/** Replace the whole history with one screen, so Back can't return to sign-up screens. */
function reset(path: '/welcome' | '/verify-email' | '/') {
  if (router.canDismiss()) router.dismissAll();
  router.replace(path);
}

function Root() {
  const { ready, user } = useAuth();
  const segments = useSegments();
  const [splash, setSplash] = useState(true);
  const first = segments[0] as string | undefined;
  const verified = user?.email_verified ?? false;

  useEffect(() => {
    if (!ready) return;
    const isPublic = !!first && PUBLIC.includes(first);
    if (!user) {
      if (!isPublic) reset('/welcome');
    } else if (!verified) {
      // Signed up (or logged in) but the email code isn't done yet: step 3 comes first.
      if (first !== 'verify-email') reset('/verify-email');
    } else if (isPublic) {
      reset('/');
    }
  }, [ready, user, verified, first]);

  const hideSplash = useCallback(() => setSplash(false), []);

  return (
    <View style={{ flex: 1, backgroundColor: C.page }}>
      <StatusBar style={splash ? 'light' : 'dark'} />
      <Stack screenOptions={{ headerShown: false, animation: 'slide_from_right', contentStyle: { backgroundColor: C.page } }}>
        <Stack.Screen name="(tabs)" options={{ animation: 'fade' }} />
        <Stack.Screen name="business" options={{ animation: 'fade' }} />
        <Stack.Screen name="welcome" options={{ animation: 'fade' }} />
        <Stack.Screen name="sign-up" />
        <Stack.Screen name="log-in" />
        <Stack.Screen name="verify-email" options={{ gestureEnabled: false }} />
        <Stack.Screen name="needs" options={{ animation: 'fade', gestureEnabled: false }} />
        <Stack.Screen name="trip/new" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
      </Stack>
      {splash ? <Splash ready={ready} onDone={hideSplash} /> : null}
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
          </ToastProvider>
        </TripsProvider>
      </AuthProvider>
    </SafeAreaProvider>
  );
}

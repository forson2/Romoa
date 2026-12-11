import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { Platform, StyleSheet, Text, TextInput, View, type ViewStyle } from 'react-native';

import { ApiError } from '../src/api';
import { useAuth } from '../src/auth';
import { Field, Page, PrimaryButton, RoundBack, SocialRow, Sub, Title } from '../src/onboarding';
import { C, FadeIn, PressableScale, T } from '../src/ui';
import { dialog } from '../src/dialog';

export default function LogIn() {
  const { signIn } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const passRef = useRef<TextInput>(null);

  const submit = async () => {
    const e: Record<string, string> = {};
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())) e.email = 'Please enter a valid email.';
    if (!password) e.password = 'Please enter your password.';
    setErrors(e);
    if (Object.keys(e).length) return;
    setBusy(true);
    try {
      // On success the layout opens Home (or the email code screen if the email isn't verified yet).
      // Admins type a code from their email first.
      if ((await signIn(email.trim(), password)) === 'admin_code') router.push('/admin-check');
    } catch (err) {
      setErrors({ form: err instanceof ApiError ? err.message : 'Something went wrong. Please try again.' });
    } finally {
      setBusy(false);
    }
  };

  const forgot = () =>
    dialog('Forgot your password?', 'Password reset by email is coming soon.');

  return (
    <Page
      gap={18}
      footer={
        <T size={15} color={C.muted} style={{ textAlign: 'center' }}>
          New to Romoa?{' '}
          <Text style={{ fontWeight: '700', color: C.primary }} onPress={() => router.replace('/sign-up')} accessibilityRole="link">
            Create account
          </Text>
        </T>
      }
    >
      <View style={{ flexDirection: 'row' }}>
        <RoundBack onPress={() => (router.canGoBack() ? router.back() : router.replace('/welcome'))} />
      </View>

      <FadeIn style={{ gap: 14, marginTop: 8 }}>
        <View style={[styles.mark, markShadow]}>
          <Ionicons name="location" size={28} color={C.white} />
        </View>
        <View style={{ gap: 6 }}>
          <Title size={30}>Welcome back</Title>
          <Sub>Log in to see your trips, bookings and saved places.</Sub>
        </View>
      </FadeIn>

      <FadeIn index={1} style={{ gap: 12 }}>
        <Field
          label="Email"
          value={email}
          onChangeText={setEmail}
          placeholder="you@example.com"
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="email-address"
          autoComplete="email"
          textContentType="emailAddress"
          returnKeyType="next"
          onSubmitEditing={() => passRef.current?.focus()}
          height={52}
          error={errors.email}
        />
        <Field
          ref={passRef}
          label="Password"
          value={password}
          onChangeText={setPassword}
          placeholder="Your password"
          secureTextEntry={!show}
          autoCapitalize="none"
          autoComplete="current-password"
          textContentType="password"
          returnKeyType="go"
          onSubmitEditing={submit}
          height={52}
          error={errors.password}
          right={
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <PressableScale
                onPress={() => setShow((v) => !v)}
                accessibilityRole="button"
                accessibilityLabel={show ? 'Hide password' : 'Show password'}
                style={styles.icon}
              >
                <Ionicons name={show ? 'eye-off-outline' : 'eye-outline'} size={20} color={C.muted} />
              </PressableScale>
              <PressableScale onPress={forgot} accessibilityRole="link" style={styles.forgot}>
                <T size={14} weight="600" color={C.primary}>
                  Forgot?
                </T>
              </PressableScale>
            </View>
          }
        />
        {errors.form ? (
          <View style={styles.formError}>
            <Ionicons name="alert-circle" size={18} color={C.red} />
            <T color={C.redDark} style={{ flex: 1 }}>
              {errors.form}
            </T>
          </View>
        ) : null}
      </FadeIn>

      <FadeIn index={2} style={{ gap: 18 }}>
        <PrimaryButton title="Log in" loading={busy} onPress={submit} />
        <SocialRow label="or log in with" />
      </FadeIn>
    </Page>
  );
}

const markShadow = Platform.select<ViewStyle>({
  ios: { shadowColor: C.blue, shadowOpacity: 0.28, shadowRadius: 11, shadowOffset: { width: 0, height: 10 } },
  default: { elevation: 6 },
}) as ViewStyle;

const styles = StyleSheet.create({
  mark: { width: 52, height: 52, borderRadius: 16, backgroundColor: C.blue, alignItems: 'center', justifyContent: 'center' },
  icon: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  forgot: { height: 44, paddingLeft: 4, paddingRight: 10, justifyContent: 'center' },
  formError: { flexDirection: 'row', gap: 8, alignItems: 'center', padding: 12, borderRadius: 14, backgroundColor: C.redSoft },
});

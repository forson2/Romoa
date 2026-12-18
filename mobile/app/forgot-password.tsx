// Forgot password: we email a 6-digit code, then you choose a new password and you're signed in.
import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { ApiError, api } from '../src/api';
import { useAuth } from '../src/auth';
import { Field, Page, PrimaryButton, RoundBack, Sub, Title } from '../src/onboarding';
import { C, FadeIn, PressableScale, T, haptic } from '../src/ui';

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

export default function ForgotPassword() {
  const params = useLocalSearchParams<{ email?: string }>();
  const { resetPassword } = useAuth();
  const [step, setStep] = useState<'email' | 'code'>('email');
  const [email, setEmail] = useState(params.email ?? '');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [wait, setWait] = useState(0);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const passRef = useRef<TextInput>(null);

  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  const fail = (err: unknown) => setErrors({ form: err instanceof ApiError ? err.message : 'Something went wrong. Please try again.' });

  const sendCode = async () => {
    if (!EMAIL.test(email.trim())) {
      setErrors({ email: 'Please enter a valid email.' });
      return;
    }
    setErrors({});
    setBusy(true);
    try {
      const out = await api.forgotPassword(email.trim());
      setWait(out.resend_after_seconds);
      setStep('code');
      haptic.firm();
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
    }
  };

  const save = async () => {
    const e: Record<string, string> = {};
    if (!/^\d{6}$/.test(code.trim())) e.code = 'Enter the 6 digits from the email.';
    if (password.length < 8) e.password = 'Use at least 8 characters.';
    else if (/^[A-Za-z]+$/.test(password)) e.password = 'Use at least one number or symbol.';
    setErrors(e);
    if (Object.keys(e).length) return;
    setBusy(true);
    try {
      await resetPassword(email.trim(), code.trim(), password);
      haptic.success();
      // Signed in: the layout opens the right home screen.
      router.replace('/');
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Page gap={18}>
      <View style={{ flexDirection: 'row' }}>
        <RoundBack onPress={() => (step === 'code' ? setStep('email') : router.canGoBack() ? router.back() : router.replace('/log-in'))} />
      </View>

      <FadeIn style={{ gap: 14, marginTop: 8 }}>
        <View style={styles.mark}>
          <Ionicons name={step === 'email' ? 'key-outline' : 'mail-open-outline'} size={26} color={C.white} />
        </View>
        <View style={{ gap: 6 }}>
          <Title size={30}>{step === 'email' ? 'Forgot your password?' : 'Check your email'}</Title>
          <Sub>
            {step === 'email'
              ? "Enter the email you signed up with and we'll send you a 6-digit code."
              : `If ${email.trim()} has a Romoa account, a code is on its way. It works for 15 minutes.`}
          </Sub>
        </View>
      </FadeIn>

      {step === 'email' ? (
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
            returnKeyType="send"
            onSubmitEditing={sendCode}
            height={52}
            error={errors.email}
          />
          <FormError text={errors.form} />
          <PrimaryButton title="Send me a code" loading={busy} onPress={sendCode} />
        </FadeIn>
      ) : (
        <FadeIn index={1} style={{ gap: 12 }}>
          <Field
            label="6-digit code"
            value={code}
            onChangeText={(v) => setCode(v.replace(/\D/g, '').slice(0, 6))}
            placeholder="123456"
            keyboardType="number-pad"
            autoComplete="one-time-code"
            textContentType="oneTimeCode"
            returnKeyType="next"
            onSubmitEditing={() => passRef.current?.focus()}
            height={52}
            error={errors.code}
          />
          <Field
            ref={passRef}
            label="New password"
            value={password}
            onChangeText={setPassword}
            placeholder="At least 8 characters, with a number or symbol"
            secureTextEntry={!show}
            autoCapitalize="none"
            autoComplete="new-password"
            textContentType="newPassword"
            returnKeyType="go"
            onSubmitEditing={save}
            height={52}
            error={errors.password}
            right={
              <PressableScale onPress={() => setShow((v) => !v)} accessibilityRole="button" accessibilityLabel={show ? 'Hide password' : 'Show password'} style={styles.icon}>
                <Ionicons name={show ? 'eye-off-outline' : 'eye-outline'} size={20} color={C.muted} />
              </PressableScale>
            }
          />
          <FormError text={errors.form} />
          <PrimaryButton title="Save and log in" loading={busy} onPress={save} />
          <PressableScale onPress={sendCode} disabled={wait > 0 || busy} accessibilityRole="button" style={styles.resend}>
            <T size={14} weight="600" color={wait > 0 ? C.faint : C.primary}>
              {wait > 0 ? `Send a new code in ${wait}s` : "Didn't get it? Send a new code"}
            </T>
          </PressableScale>
        </FadeIn>
      )}
    </Page>
  );
}

function FormError({ text }: { text?: string }) {
  if (!text) return null;
  return (
    <View style={styles.formError}>
      <Ionicons name="alert-circle" size={18} color={C.red} />
      <T color={C.redDark} style={{ flex: 1 }}>
        {text}
      </T>
    </View>
  );
}

const styles = StyleSheet.create({
  mark: { width: 52, height: 52, borderRadius: 16, backgroundColor: C.blue, alignItems: 'center', justifyContent: 'center' },
  icon: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  resend: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  formError: { flexDirection: 'row', gap: 8, alignItems: 'center', padding: 12, borderRadius: 14, backgroundColor: C.redSoft },
});

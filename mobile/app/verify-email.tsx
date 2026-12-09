import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Animated, StyleSheet, Text, TextInput, View } from 'react-native';

import { ApiError, errorMessage } from '../src/api';
import { useAuth } from '../src/auth';
import { Field, Page, PrimaryButton, StepHeader, Sub, Title } from '../src/onboarding';
import { C, FadeIn, PressableScale, T } from '../src/ui';
import { dialog } from '../src/dialog';

const LENGTH = 6;
const RESEND_SECONDS = 45;

export default function VerifyEmail() {
  const { user, verifyEmail, resendCode, changeEmail, signOut } = useAuth();
  const [code, setCode] = useState('');
  const [focused, setFocused] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [wait, setWait] = useState(RESEND_SECONDS);
  const [editing, setEditing] = useState(false);
  const [newEmail, setNewEmail] = useState('');
  const [emailError, setEmailError] = useState<string | undefined>();
  const input = useRef<TextInput>(null);
  const shake = useRef(new Animated.Value(0)).current;

  // Count down to "Resend code".
  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  const wobble = () => {
    shake.setValue(0);
    Animated.sequence(
      [10, -10, 7, -7, 0].map((v) => Animated.timing(shake, { toValue: v, duration: 55, useNativeDriver: true })),
    ).start();
  };

  const submit = async (value = code) => {
    if (value.length !== LENGTH || busy) return;
    setBusy(true);
    setError(null);
    try {
      const verified = await verifyEmail(value);
      // Travellers pick what matters to them; businesses set up their business.
      router.replace(verified.role === 'traveller' ? '/needs' : '/business-start');
    } catch (e) {
      setError(errorMessage(e));
      setCode('');
      wobble();
      input.current?.focus();
    } finally {
      setBusy(false);
    }
  };

  const onChange = (text: string) => {
    const digits = text.replace(/\D/g, '').slice(0, LENGTH);
    setCode(digits);
    if (error) setError(null);
    if (digits.length === LENGTH) void submit(digits);
  };

  const resend = async () => {
    try {
      const sent = await resendCode();
      setWait(sent.resend_after_seconds);
      setError(null);
      dialog('New code sent', `Check ${sent.email}. It can take a minute to arrive.`);
    } catch (e) {
      dialog('Could not send', errorMessage(e));
    }
  };

  const saveEmail = async () => {
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(newEmail.trim())) {
      setEmailError('Please enter a valid email.');
      return;
    }
    setBusy(true);
    try {
      await changeEmail(newEmail.trim());
      setEditing(false);
      setEmailError(undefined);
      setCode('');
      setWait(RESEND_SECONDS);
    } catch (e) {
      setEmailError(e instanceof ApiError ? e.message : errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const leave = () =>
    dialog('Leave sign-up?', 'Your account is saved. Log in later to finish with a new code.', [
      { text: 'Stay', style: 'cancel' },
      { text: 'Leave', style: 'destructive', onPress: () => signOut() },
    ]);

  return (
    <Page footer={<PrimaryButton title="Verify and finish" loading={busy} disabled={code.length !== LENGTH} onPress={() => submit()} />}>
      <StepHeader step={3} onBack={leave} />

      <FadeIn style={{ gap: 22 }}>
        <View style={styles.envelope}>
          <Ionicons name="mail-outline" size={30} color={C.primary} />
        </View>

        <View style={{ gap: 6 }}>
          <Title>Check your email</Title>
          <Sub>
            We sent a 6-digit code to <Text style={{ fontWeight: '700', color: C.ink }}>{user?.email}</Text>.{' '}
            <Text
              style={{ fontWeight: '600', color: C.primary }}
              onPress={() => {
                setNewEmail(user?.email ?? '');
                setEditing((v) => !v);
              }}
              accessibilityRole="button"
            >
              Change
            </Text>
          </Sub>
        </View>

        {editing ? (
          <FadeIn style={{ gap: 10 }}>
            <Field
              label="New email"
              value={newEmail}
              onChangeText={setNewEmail}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="email-address"
              autoComplete="email"
              error={emailError}
              returnKeyType="send"
              onSubmitEditing={saveEmail}
            />
            <PressableScale onPress={saveEmail} accessibilityRole="button" style={styles.sendNew}>
              <T size={15} weight="700" color={C.primary}>
                Send code to this email
              </T>
            </PressableScale>
          </FadeIn>
        ) : null}

        <View style={{ gap: 8 }}>
          <T size={13} weight="600">
            Verification code
          </T>
          <Animated.View style={{ transform: [{ translateX: shake }] }}>
            <PressableScale onPress={() => input.current?.focus()} haptic={false} accessibilityLabel="Verification code" style={styles.boxes}>
              {Array.from({ length: LENGTH }, (_, i) => {
                const active = focused && i === Math.min(code.length, LENGTH - 1);
                return (
                  <View key={i} style={[styles.box, active ? styles.boxActive : null, error ? styles.boxError : null]}>
                    <T size={24} weight="700">
                      {code[i] ?? ''}
                    </T>
                  </View>
                );
              })}
            </PressableScale>
            {/* One real input under the boxes, so paste and the keyboard's code suggestion both work. */}
            <TextInput
              ref={input}
              value={code}
              onChangeText={onChange}
              onFocus={() => setFocused(true)}
              onBlur={() => setFocused(false)}
              keyboardType="number-pad"
              textContentType="oneTimeCode"
              autoComplete="one-time-code"
              maxLength={LENGTH}
              autoFocus
              caretHidden
              style={styles.hidden}
              accessibilityLabel="Verification code"
            />
          </Animated.View>
          {error ? (
            <T size={13} color={C.red}>
              {error}
            </T>
          ) : null}
        </View>

        <View style={styles.resendRow}>
          <T size={14} color={C.muted}>
            Didn't get it? Check spam.
          </T>
          <PressableScale onPress={resend} disabled={wait > 0} accessibilityRole="button" style={{ minHeight: 32, justifyContent: 'center' }}>
            <T size={14} weight="600" color={wait > 0 ? '#64748B' : C.primary}>
              {wait > 0 ? `Resend in 0:${String(wait).padStart(2, '0')}` : 'Resend code'}
            </T>
          </PressableScale>
        </View>
      </FadeIn>
    </Page>
  );
}

const styles = StyleSheet.create({
  envelope: { width: 64, height: 64, borderRadius: 20, backgroundColor: C.sky, alignItems: 'center', justifyContent: 'center' },
  boxes: { flexDirection: 'row', gap: 8 },
  box: {
    flex: 1,
    height: 58,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: C.edge,
    backgroundColor: C.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  boxActive: { borderWidth: 2, borderColor: C.primary },
  boxError: { borderColor: C.red },
  hidden: { position: 'absolute', width: 1, height: 1, opacity: 0 },
  resendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 16,
    backgroundColor: C.white,
    borderWidth: 1,
    borderColor: C.line,
  },
  sendNew: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
});

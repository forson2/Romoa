import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Animated, StyleSheet, Text, TextInput, View } from 'react-native';

import { ApiError, errorMessage } from '../src/api';
import { useAuth } from '../src/auth';
import { dialog } from '../src/dialog';
import { Page, PrimaryButton, RoundBack, Sub, Title } from '../src/onboarding';
import { C, FadeIn, PressableScale, T, haptic } from '../src/ui';

const LENGTH = 6;

/** Admin sign-in, step 2: the 6-digit code we emailed. Every admin sign-in needs one. */
export default function AdminCheck() {
  const { adminStep, adminVerify, adminResend, cancelAdmin } = useAuth();
  const [code, setCode] = useState('');
  const [focused, setFocused] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [locked, setLocked] = useState(false);
  const [wait, setWait] = useState(adminStep?.resendAfter ?? 45);
  const input = useRef<TextInput>(null);
  const shake = useRef(new Animated.Value(0)).current;

  // Opened without a password step (e.g. after the app was closed): start again.
  useEffect(() => {
    if (!adminStep) router.replace('/log-in');
  }, [adminStep]);

  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  const wobble = () => {
    shake.setValue(0);
    Animated.sequence([10, -10, 7, -7, 0].map((v) => Animated.timing(shake, { toValue: v, duration: 55, useNativeDriver: true }))).start();
  };

  const back = () => {
    cancelAdmin();
    if (router.canGoBack()) router.back();
    else router.replace('/log-in');
  };

  const submit = async (value = code) => {
    if (value.length !== LENGTH || busy || locked) return;
    setBusy(true);
    setError(null);
    try {
      await adminVerify(value);
      haptic.success();
      // The layout now sees an admin and opens the admin section.
    } catch (e) {
      const err = e instanceof ApiError ? e : null;
      if (err?.code === 'step_expired') {
        dialog('Please log in again', err.message, [{ text: 'OK', onPress: back }]);
        return;
      }
      if (err?.code === 'admin_locked') setLocked(true);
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
    if (error && !locked) setError(null);
    if (digits.length === LENGTH) void submit(digits);
  };

  const resend = async () => {
    try {
      const sent = await adminResend();
      setWait(sent.resend_after_seconds);
      setError(null);
      setCode('');
      dialog('New code sent', `Check ${sent.email}. The old code no longer works.`, undefined, 'mail-outline');
    } catch (e) {
      dialog('Could not send', errorMessage(e));
    }
  };

  return (
    <Page
      footer={
        <PrimaryButton title={locked ? 'Locked for now' : 'Open admin'} loading={busy} disabled={code.length !== LENGTH || locked} onPress={() => submit()} />
      }
    >
      <View style={{ flexDirection: 'row' }}>
        <RoundBack onPress={back} />
      </View>

      <FadeIn style={{ gap: 22 }}>
        <View style={styles.shield}>
          <Ionicons name="shield-checkmark" size={30} color={C.white} />
        </View>

        <View style={{ gap: 6 }}>
          <Title>Check it's you</Title>
          <Sub>
            Admin sign-in needs a code every time. We sent 6 digits to{' '}
            <Text style={{ fontWeight: '700', color: C.ink }}>{adminStep?.email}</Text>.
          </Sub>
        </View>

        <View style={{ gap: 8 }}>
          <Animated.View style={{ transform: [{ translateX: shake }] }}>
            <PressableScale onPress={() => input.current?.focus()} haptic={false} accessibilityLabel="Admin code" style={styles.boxes}>
              {Array.from({ length: LENGTH }, (_, i) => {
                const active = focused && !locked && i === Math.min(code.length, LENGTH - 1);
                return (
                  <View key={i} style={[styles.box, active ? styles.boxActive : null, error ? styles.boxError : null]}>
                    <T size={24} weight="700">
                      {code[i] ?? ''}
                    </T>
                  </View>
                );
              })}
            </PressableScale>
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
              editable={!locked}
              style={styles.hidden}
              accessibilityLabel="Admin code"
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
            Code expires in 10 minutes.
          </T>
          <PressableScale
            onPress={resend}
            disabled={wait > 0 || locked}
            accessibilityRole="button"
            style={{ minHeight: 32, justifyContent: 'center' }}
          >
            <T size={14} weight="600" color={wait > 0 || locked ? C.faint : C.primary}>
              {wait > 0 ? `New code in 0:${String(wait).padStart(2, '0')}` : 'Send a new code'}
            </T>
          </PressableScale>
        </View>

        <View style={styles.note}>
          <Ionicons name="lock-closed-outline" size={16} color={C.faint} />
          <T size={13} color={C.muted} style={{ flex: 1 }}>
            5 wrong codes lock admin sign-in for 15 minutes. If you didn't try to sign in, tell the Romoa owner.
          </T>
        </View>
      </FadeIn>
    </Page>
  );
}

const styles = StyleSheet.create({
  shield: { width: 64, height: 64, borderRadius: 20, backgroundColor: C.ink, alignItems: 'center', justifyContent: 'center' },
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
  note: { flexDirection: 'row', gap: 8, alignItems: 'flex-start' },
});

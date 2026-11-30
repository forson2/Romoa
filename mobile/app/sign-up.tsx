import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';

import { ApiError } from '../src/api';
import { useAuth } from '../src/auth';
import { Field, Page, PrimaryButton, Rule, StepHeader, Sub, Title } from '../src/onboarding';
import { C, FadeIn, type IconName, PressableScale, T } from '../src/ui';

type Account = 'traveller' | 'business';

function AccountCard({
  on,
  icon,
  tile,
  ink,
  title,
  body,
  onPress,
}: {
  on: boolean;
  icon: IconName;
  tile: string;
  ink: string;
  title: string;
  body: string;
  onPress: () => void;
}) {
  return (
    <PressableScale
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ selected: on }}
      accessibilityLabel={`${title}. ${body}`}
      style={[styles.card, on ? styles.cardOn : null]}
    >
      <View style={[styles.tile, { backgroundColor: tile }]}>
        <Ionicons name={icon} size={26} color={ink} />
      </View>
      <View style={{ flex: 1, gap: 3 }}>
        <T size={17} weight="700">
          {title}
        </T>
        <T size={14} color={C.muted} style={{ lineHeight: 20 }}>
          {body}
        </T>
      </View>
      <View style={[styles.radio, on ? styles.radioOn : null]}>{on ? <Ionicons name="checkmark" size={14} color={C.white} /> : null}</View>
    </PressableScale>
  );
}

export default function SignUp() {
  const { signUp } = useAuth();
  const params = useLocalSearchParams<{ type?: string }>();
  const [step, setStep] = useState<1 | 2>(1);
  const [account, setAccount] = useState<Account>(params.type === 'business' ? 'business' : 'traveller');
  const [first, setFirst] = useState('');
  const [last, setLast] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const lastRef = useRef<TextInput>(null);
  const emailRef = useRef<TextInput>(null);
  const passRef = useRef<TextInput>(null);
  const confirmRef = useRef<TextInput>(null);

  const longEnough = password.length >= 8;
  const hasSymbol = /[^A-Za-z]/.test(password);

  const back = () => {
    if (step === 2) setStep(1);
    else if (router.canGoBack()) router.back();
    else router.replace('/welcome');
  };

  const create = async () => {
    const e: Record<string, string> = {};
    if (!first.trim()) e.first = 'Please enter your first name.';
    if (!last.trim()) e.last = 'Please enter your last name.';
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())) e.email = 'Please enter a valid email.';
    if (!longEnough || !hasSymbol) e.password = 'Use at least 8 characters with a number or symbol.';
    else if (confirm !== password) e.confirm = "The passwords don't match.";
    setErrors(e);
    if (Object.keys(e).length) return;
    setBusy(true);
    try {
      // The account is made now; the layout then opens step 3 (the email code).
      await signUp({ email: email.trim(), password, full_name: `${first.trim()} ${last.trim()}`, account });
    } catch (err) {
      if (err instanceof ApiError && err.code === 'email_taken') setErrors({ email: err.message });
      else if (err instanceof ApiError && err.fields.length) {
        const map: Record<string, string> = { full_name: 'first' };
        setErrors(Object.fromEntries(err.fields.map((f) => [map[f.field] ?? f.field, f.message])));
      } else setErrors({ form: err instanceof ApiError ? err.message : 'Something went wrong. Please try again.' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Page
      footer={
        <>
          {errors.form ? (
            <View style={styles.formError}>
              <Ionicons name="alert-circle" size={18} color={C.red} />
              <T color={C.redDark} style={{ flex: 1 }}>
                {errors.form}
              </T>
            </View>
          ) : null}
          <PrimaryButton title="Continue" loading={busy} onPress={step === 1 ? () => setStep(2) : create} />
          <T size={15} color={C.muted} style={{ textAlign: 'center' }}>
            Already have an account?{' '}
            <Text style={{ fontWeight: '700', color: C.primary }} onPress={() => router.replace('/log-in')} accessibilityRole="link">
              Log in
            </Text>
          </T>
        </>
      }
    >
      <StepHeader step={step} onBack={back} />

      {step === 1 ? (
        <FadeIn key="s1" style={{ gap: 22 }}>
          <View style={{ gap: 6 }}>
            <Title>How will you use Romoa?</Title>
            <Sub>Pick one. You can change it later in Profile.</Sub>
          </View>
          <View style={{ gap: 12 }}>
            <AccountCard
              on={account === 'traveller'}
              onPress={() => setAccount('traveller')}
              icon="briefcase-outline"
              tile={C.sky}
              ink={C.primary}
              title="I'm travelling"
              body="Plan, book stays and services, and stay safe"
            />
            <AccountCard
              on={account === 'business'}
              onPress={() => setAccount('business')}
              icon="business-outline"
              tile={C.amberSoft}
              ink={C.amberInk}
              title="I'm a business"
              body="List your stay or service for free and get booked"
            />
          </View>
        </FadeIn>
      ) : (
        <FadeIn key="s2" style={{ gap: 18 }}>
          <View style={{ gap: 6 }}>
            <Title>Create your account</Title>
            <Sub>
              {account === 'business'
                ? 'Your own details. You’ll set up your business next.'
                : 'We’ll send booking confirmations to your email.'}
            </Sub>
          </View>
          <View style={{ gap: 12 }}>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <View style={{ flex: 1 }}>
                <Field
                  label="First name"
                  value={first}
                  onChangeText={setFirst}
                  placeholder="Amina"
                  autoComplete="given-name"
                  textContentType="givenName"
                  returnKeyType="next"
                  onSubmitEditing={() => lastRef.current?.focus()}
                  error={errors.first}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Field
                  ref={lastRef}
                  label="Last name"
                  value={last}
                  onChangeText={setLast}
                  placeholder="Hassan"
                  autoComplete="family-name"
                  textContentType="familyName"
                  returnKeyType="next"
                  onSubmitEditing={() => emailRef.current?.focus()}
                  error={errors.last}
                />
              </View>
            </View>
            <Field
              ref={emailRef}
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
              error={errors.email}
            />
            <Field
              ref={passRef}
              label="Password"
              value={password}
              onChangeText={setPassword}
              placeholder="At least 8 characters"
              secureTextEntry={!show}
              autoCapitalize="none"
              autoComplete="new-password"
              textContentType="newPassword"
              returnKeyType="next"
              onSubmitEditing={() => confirmRef.current?.focus()}
              error={errors.password}
              right={
                <PressableScale onPress={() => setShow((v) => !v)} accessibilityRole="button" style={styles.show} haptic={false}>
                  <T size={14} weight="600" color={C.primary}>
                    {show ? 'Hide' : 'Show'}
                  </T>
                </PressableScale>
              }
            />
            <Field
              ref={confirmRef}
              label="Confirm password"
              value={confirm}
              onChangeText={setConfirm}
              placeholder="Type it again"
              secureTextEntry={!show}
              autoCapitalize="none"
              autoComplete="new-password"
              textContentType="newPassword"
              returnKeyType="go"
              onSubmitEditing={create}
              error={errors.confirm}
            />
            <View style={{ flexDirection: 'row', gap: 16, flexWrap: 'wrap' }}>
              <Rule ok={longEnough} label="8+ characters" />
              <Rule ok={hasSymbol} label="One number or symbol" />
            </View>
          </View>
        </FadeIn>
      )}
    </Page>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: 16,
    borderRadius: 20,
    borderWidth: 2,
    borderColor: C.edge,
    backgroundColor: C.white,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  cardOn: { borderColor: C.primary, backgroundColor: C.soft },
  tile: { width: 52, height: 52, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  radio: { width: 24, height: 24, borderRadius: 12, borderWidth: 2, borderColor: C.edge, alignItems: 'center', justifyContent: 'center' },
  radioOn: { borderColor: C.primary, backgroundColor: C.primary },
  show: { height: 44, paddingHorizontal: 12, justifyContent: 'center' },
  formError: { flexDirection: 'row', gap: 8, alignItems: 'center', padding: 12, borderRadius: 14, backgroundColor: C.redSoft },
});

/** Building blocks for the welcome, sign-up, log-in and needs screens (the "light & calm" design). */
import { Ionicons } from '@expo/vector-icons';
import { type ReactNode, forwardRef, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Animated,
  Easing,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  TextInput,
  type TextInputProps,
  View,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { C, type IconName, PressableScale, T } from './ui';

/** Full-height page on the light blue background. Scrolls when the keyboard or a small phone needs it. */
export function Page({ children, footer, gap = 20 }: { children: ReactNode; footer?: ReactNode; gap?: number }) {
  const insets = useSafeAreaInsets();
  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: C.page }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView
        contentContainerStyle={{ flexGrow: 1, paddingTop: insets.top + 16, paddingBottom: insets.bottom + 20, paddingHorizontal: 24 }}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={{ gap }}>{children}</View>
        {footer ? <View style={styles.footer}>{footer}</View> : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

/** The small brand: blue pin tile and the "romoa" wordmark. */
export function Brand({ size = 34, word = 22 }: { size?: number; word?: number }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }} accessibilityRole="header" accessibilityLabel="Romoa">
      <View style={{ width: size, height: size, borderRadius: size * 0.32, backgroundColor: C.blue, alignItems: 'center', justifyContent: 'center' }}>
        <Ionicons name="location" size={size * 0.59} color={C.white} />
      </View>
      <T size={word} weight="700" style={{ letterSpacing: -0.6 }}>
        romoa
      </T>
    </View>
  );
}

export function Title({ children, size = 28 }: { children: ReactNode; size?: number }) {
  return (
    <T size={size} weight="700" style={{ letterSpacing: -0.8, lineHeight: size + 6 }}>
      {children}
    </T>
  );
}

export function Sub({ children }: { children: ReactNode }) {
  return (
    <T size={15} color={C.muted} style={{ lineHeight: 22 }}>
      {children}
    </T>
  );
}

export function PrimaryButton({ title, onPress, loading, disabled }: { title: string; onPress: () => void; loading?: boolean; disabled?: boolean }) {
  return (
    <PressableScale
      onPress={onPress}
      disabled={disabled || loading}
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityState={{ disabled: !!(disabled || loading), busy: !!loading }}
      style={[styles.primary, styles.primaryShadow]}
    >
      {loading ? (
        <ActivityIndicator color={C.white} />
      ) : (
        <T size={17} weight="700" color={C.white}>
          {title}
        </T>
      )}
    </PressableScale>
  );
}

export function OutlineButton({ title, onPress, style }: { title: string; onPress: () => void; style?: ViewStyle }) {
  return (
    <PressableScale onPress={onPress} accessibilityRole="button" accessibilityLabel={title} style={[styles.outline, style]}>
      <T size={17} weight="600">
        {title}
      </T>
    </PressableScale>
  );
}

export function RoundBack({ onPress }: { onPress: () => void }) {
  return (
    <PressableScale onPress={onPress} accessibilityRole="button" accessibilityLabel="Back" style={styles.back}>
      <Ionicons name="chevron-back" size={22} color={C.ink} />
    </PressableScale>
  );
}

/** "or continue with" line plus Google and Apple buttons. */
export function SocialRow({ label = 'or continue with' }: { label?: string }) {
  const soon = (name: string) =>
    Alert.alert(`${name} sign-in is coming soon`, 'For now, please use your email and a password.');
  return (
    <View style={{ gap: 16 }}>
      <View style={styles.dividerRow}>
        <View style={styles.dividerLine} />
        <T size={13} weight="500" color={C.muted}>
          {label}
        </T>
        <View style={styles.dividerLine} />
      </View>
      <View style={{ flexDirection: 'row', gap: 12 }}>
        <PressableScale onPress={() => soon('Google')} accessibilityRole="button" accessibilityLabel="Continue with Google" outerStyle={{ flex: 1 }} style={[styles.social, styles.google]}>
          <Ionicons name="logo-google" size={18} color="#4285F4" />
          <T size={16} weight="600">
            Google
          </T>
        </PressableScale>
        <PressableScale onPress={() => soon('Apple')} accessibilityRole="button" accessibilityLabel="Continue with Apple" outerStyle={{ flex: 1 }} style={[styles.social, styles.apple]}>
          <Ionicons name="logo-apple" size={19} color={C.white} />
          <T size={16} weight="600" color={C.white}>
            Apple
          </T>
        </PressableScale>
      </View>
    </View>
  );
}

type FieldProps = TextInputProps & { label: string; error?: string; right?: ReactNode; height?: number };

/** A labelled input: white, rounded, with a blue focus ring. */
export const Field = forwardRef<TextInput, FieldProps>(function Field({ label, error, right, height = 50, style, ...input }, ref) {
  const [focused, setFocused] = useState(false);
  const borderColor = error ? C.red : focused ? C.primary : C.edge;
  return (
    <View style={{ gap: 6 }}>
      <T size={13} weight="600">
        {label}
      </T>
      <View
        style={[
          styles.inputBox,
          { height, borderColor, borderWidth: focused || error ? 2 : 1.5 },
          focused && !error ? styles.focusGlow : null,
        ]}
      >
        <TextInput
          placeholderTextColor={C.slate}
          accessibilityLabel={label}
          {...input}
          ref={ref}
          style={[styles.input, style]}
          onFocus={(e) => {
            setFocused(true);
            input.onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            input.onBlur?.(e);
          }}
        />
        {right}
      </View>
      {error ? (
        <T size={13} color={C.red}>
          {error}
        </T>
      ) : null}
    </View>
  );
});

/** "Step 2 of 3" with a back button and a three-part progress bar whose parts fill in. */
export function StepHeader({ step, total = 3, onBack }: { step: number; total?: number; onBack: () => void }) {
  return (
    <View style={{ gap: 14 }}>
      <View style={styles.between}>
        <RoundBack onPress={onBack} />
        <T size={13} weight="600" color={C.muted}>
          Step {step} of {total}
        </T>
      </View>
      <View style={{ flexDirection: 'row', gap: 6 }} accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: total, now: step }}>
        {Array.from({ length: total }, (_, i) => (
          <Bar key={i} on={i < step} />
        ))}
      </View>
    </View>
  );
}

function Bar({ on }: { on: boolean }) {
  const v = useRef(new Animated.Value(on ? 1 : 0)).current;
  useEffect(() => {
    Animated.timing(v, { toValue: on ? 1 : 0, duration: 300, easing: Easing.out(Easing.quad), useNativeDriver: false }).start();
  }, [on, v]);
  return (
    <Animated.View
      style={{ flex: 1, height: 5, borderRadius: 3, backgroundColor: v.interpolate({ inputRange: [0, 1], outputRange: [C.edge, C.primary] }) }}
    />
  );
}

/** A small rule line that turns green with a tick when it is met. */
export function Rule({ ok, label }: { ok: boolean; label: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <View style={[styles.ruleDot, ok ? { backgroundColor: C.green, borderColor: C.green } : null]}>
        {ok ? <Ionicons name="checkmark" size={10} color={C.white} /> : null}
      </View>
      <T size={13} color={ok ? C.green : C.muted}>
        {label}
      </T>
    </View>
  );
}

/** Selectable pill with an icon (used on the needs screen). */
export function ChoiceChip({ label, icon, on, onPress }: { label: string; icon: IconName; on: boolean; onPress: () => void }) {
  return (
    <PressableScale
      onPress={onPress}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: on }}
      accessibilityLabel={label}
      style={[styles.chip, on ? styles.chipOn : null]}
    >
      <Ionicons name={icon} size={17} color={on ? C.white : C.primary} />
      <T size={13} weight="600" color={on ? C.white : C.ink}>
        {label}
      </T>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  footer: { marginTop: 'auto', paddingTop: 20, gap: 12 },
  primary: { height: 56, borderRadius: 16, backgroundColor: C.primary, alignItems: 'center', justifyContent: 'center' },
  primaryShadow: Platform.select<ViewStyle>({
    ios: { shadowColor: C.primary, shadowOpacity: 0.28, shadowRadius: 11, shadowOffset: { width: 0, height: 10 } },
    default: { elevation: 6 },
  }) as ViewStyle,
  outline: { height: 56, borderRadius: 16, borderWidth: 1.5, borderColor: C.edge, backgroundColor: C.white, alignItems: 'center', justifyContent: 'center' },
  back: { width: 44, height: 44, borderRadius: 22, backgroundColor: C.white, borderWidth: 1, borderColor: C.line, alignItems: 'center', justifyContent: 'center' },
  dividerRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  dividerLine: { flex: 1, height: 1, backgroundColor: C.edge },
  social: { height: 52, borderRadius: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  google: { borderWidth: 1.5, borderColor: C.edge, backgroundColor: C.white },
  apple: { backgroundColor: C.ink },
  inputBox: { flexDirection: 'row', alignItems: 'center', borderRadius: 14, backgroundColor: C.white, paddingLeft: 14, paddingRight: 4 },
  focusGlow: Platform.select<ViewStyle>({
    ios: { shadowColor: C.primary, shadowOpacity: 0.18, shadowRadius: 4, shadowOffset: { width: 0, height: 0 } },
    default: {},
  }) as ViewStyle,
  input: { flex: 1, height: '100%', fontSize: 16, color: C.ink, paddingVertical: 0 },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  ruleDot: { width: 14, height: 14, borderRadius: 7, borderWidth: 2, borderColor: C.edge, alignItems: 'center', justifyContent: 'center' },
  chip: { height: 38, paddingLeft: 9, paddingRight: 12, borderRadius: 19, borderWidth: 1.5, borderColor: C.line, backgroundColor: C.white, flexDirection: 'row', alignItems: 'center', gap: 6 },
  chipOn: { backgroundColor: C.primary, borderColor: C.primary },
});

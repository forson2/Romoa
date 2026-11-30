import { Ionicons } from '@expo/vector-icons';
import { BlurView } from 'expo-blur';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { type ComponentProps, type ReactNode, useEffect, useRef } from 'react';
import {
  ActivityIndicator,
  Animated,
  Easing,
  Image,
  Platform,
  Pressable,
  type PressableProps,
  RefreshControl,
  ScrollView,
  type StyleProp,
  StyleSheet,
  Text,
  type TextStyle,
  View,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { palette } from './format';

export const C = {
  blue: '#2563EB',
  blueDark: '#1D4ED8',
  ink: '#0F172A',
  body: '#334155',
  muted: '#475569',
  faint: '#64748B',
  line: '#E2E8F0',
  soft: '#EFF6FF',
  softLine: '#DBEAFE',
  bg: '#F8FAFC',
  white: '#FFFFFF',
  green: '#15803D',
  greenSoft: '#DCFCE7',
  red: '#DC2626',
  redDark: '#B91C1C',
  redSoft: '#FEF2F2',
  amberSoft: '#FEF3C7',
  amberInk: '#92400E',
  // Light & calm onboarding look
  page: '#F5F9FF',
  primary: '#1D4ED8',
  edge: '#CBD5E1',
  sky: '#DBEAFE',
  slate: '#94A3B8',
};

export const shadow: ViewStyle = Platform.select<ViewStyle>({
  ios: { shadowColor: '#0F172A', shadowOpacity: 0.08, shadowRadius: 12, shadowOffset: { width: 1, height: 4 } },
  default: { elevation: 3 },
}) as ViewStyle;

export const shadowLg: ViewStyle = Platform.select<ViewStyle>({
  ios: { shadowColor: '#0F172A', shadowOpacity: 0.16, shadowRadius: 24, shadowOffset: { width: 2, height: 16 } },
  default: { elevation: 10 },
}) as ViewStyle;

export type IconName = ComponentProps<typeof Ionicons>['name'];

export const tap = () => {
  Haptics.selectionAsync().catch(() => undefined);
};

// ---------- motion ----------

/** Fades and lifts its children into place. Use `index` to stagger a list. */
export function FadeIn({ children, index = 0, style }: { children: ReactNode; index?: number; style?: StyleProp<ViewStyle> }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(v, {
      toValue: 1,
      duration: 520,
      delay: Math.min(index, 10) * 60,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [v, index]);
  return (
    <Animated.View
      style={[style, { opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [18, 0] }) }] }]}
    >
      {children}
    </Animated.View>
  );
}

/** A pressable that springs down slightly when touched. */
export function PressableScale({
  children,
  style,
  outerStyle,
  haptic = true,
  onPress,
  disabled,
  ...rest
}: Omit<PressableProps, 'style' | 'children'> & {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  /** Layout for the touch area itself, e.g. { flex: 1 } inside a row. */
  outerStyle?: StyleProp<ViewStyle>;
  haptic?: boolean;
}) {
  const scale = useRef(new Animated.Value(1)).current;
  const to = (value: number) =>
    Animated.spring(scale, { toValue: value, useNativeDriver: true, speed: 40, bounciness: value === 1 ? 8 : 0 }).start();
  return (
    <Pressable
      {...rest}
      style={outerStyle}
      disabled={disabled}
      onPressIn={() => to(0.96)}
      onPressOut={() => to(1)}
      onPress={(e) => {
        if (haptic) tap();
        onPress?.(e);
      }}
    >
      <Animated.View style={[style, { transform: [{ scale }] }, disabled ? { opacity: 0.5 } : null]}>{children}</Animated.View>
    </Pressable>
  );
}

// ---------- layout ----------

export function Screen({
  children,
  refreshing,
  onRefresh,
  padTop = true,
  bottomSpace = 120,
  background = C.bg,
}: {
  children: ReactNode;
  refreshing?: boolean;
  onRefresh?: () => void;
  padTop?: boolean;
  bottomSpace?: number;
  background?: string;
}) {
  const insets = useSafeAreaInsets();
  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: background }}
      contentContainerStyle={{ paddingTop: padTop ? insets.top + 12 : 0, paddingBottom: insets.bottom + bottomSpace }}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      refreshControl={onRefresh ? <RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} tintColor={C.blue} /> : undefined}
    >
      {children}
    </ScrollView>
  );
}

export function Glass({ children, style, intensity = 60 }: { children: ReactNode; style?: StyleProp<ViewStyle>; intensity?: number }) {
  return (
    <View style={[styles.glassWrap, shadowLg, style]}>
      <BlurView intensity={intensity} tint="light" style={StyleSheet.absoluteFill} />
      <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(255,255,255,0.72)' }]} />
      {children}
    </View>
  );
}

/** A fixed bar at the bottom of a screen, e.g. a price and a Book button. */
export function BottomBar({ children }: { children: ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <Glass style={[styles.bottomBar, { bottom: Math.max(insets.bottom, 12) + 8 }]}>
      <View style={styles.bottomBarInner}>{children}</View>
    </Glass>
  );
}

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.card, shadow, style]}>{children}</View>;
}

// ---------- text ----------

export function T({
  children,
  style,
  size = 15,
  weight = '400',
  color = C.ink,
  lines,
}: {
  children: ReactNode;
  style?: StyleProp<TextStyle>;
  size?: number;
  weight?: '400' | '500' | '600' | '700';
  color?: string;
  lines?: number;
}) {
  return (
    <Text numberOfLines={lines} style={[{ fontSize: size, fontWeight: weight, color, lineHeight: Math.round(size * 1.38) }, style]}>
      {children}
    </Text>
  );
}

export const H1 = ({ children, color }: { children: ReactNode; color?: string }) => (
  <T size={30} weight="700" color={color} style={{ letterSpacing: -0.5, lineHeight: 36 }}>
    {children}
  </T>
);
export const H2 = ({ children }: { children: ReactNode }) => (
  <T size={22} weight="700" style={{ lineHeight: 28 }}>
    {children}
  </T>
);
export const H3 = ({ children }: { children: ReactNode }) => (
  <T size={19} weight="700" style={{ lineHeight: 25 }}>
    {children}
  </T>
);

// ---------- controls ----------

export function Button({
  title,
  onPress,
  kind = 'primary',
  icon,
  loading,
  disabled,
  style,
}: {
  title: string;
  onPress: () => void;
  kind?: 'primary' | 'ghost' | 'danger' | 'dark';
  icon?: IconName;
  loading?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const bg = { primary: C.blue, ghost: C.white, danger: C.red, dark: C.ink }[kind];
  const fg = kind === 'ghost' ? C.ink : C.white;
  return (
    <PressableScale
      onPress={onPress}
      disabled={disabled || loading}
      accessibilityRole="button"
      accessibilityLabel={title}
      style={[
        styles.button,
        { backgroundColor: bg },
        kind === 'ghost' ? { borderWidth: 1, borderColor: C.line } : kind === 'primary' ? styles.buttonGlow : null,
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={fg} />
      ) : (
        <>
          {icon ? <Ionicons name={icon} size={20} color={fg} /> : null}
          <T size={17} weight="600" color={fg}>
            {title}
          </T>
        </>
      )}
    </PressableScale>
  );
}

export function Pill({
  label,
  selected,
  onPress,
  icon,
  tone = 'blue',
}: {
  label: string;
  selected?: boolean;
  onPress?: () => void;
  icon?: IconName;
  tone?: 'blue' | 'red';
}) {
  const on = tone === 'red' ? C.red : C.blue;
  return (
    <PressableScale
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: !!selected }}
      style={[styles.pill, selected ? { backgroundColor: on, borderColor: on } : null]}
    >
      {icon ? <Ionicons name={icon} size={15} color={selected ? C.white : C.body} /> : null}
      <T size={14} weight="500" color={selected ? C.white : C.body}>
        {label}
      </T>
    </PressableScale>
  );
}

export function RoundButton({
  icon,
  onPress,
  label,
  light,
}: {
  icon: IconName;
  onPress: () => void;
  label: string;
  light?: boolean;
}) {
  return (
    <PressableScale
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={[styles.round, light ? styles.roundLight : [styles.roundWhite, shadow]]}
    >
      <Ionicons name={icon} size={22} color={light ? C.white : C.ink} />
    </PressableScale>
  );
}

export function Stepper({ value, min, max, onChange, label }: { value: number; min: number; max: number; onChange: (v: number) => void; label: string }) {
  return (
    <View style={styles.stepper} accessibilityLabel={`${label}: ${value}`}>
      <PressableScale onPress={() => onChange(Math.max(min, value - 1))} disabled={value <= min} accessibilityLabel={`Fewer ${label}`} style={styles.stepBtn}>
        <Ionicons name="remove" size={20} color={C.ink} />
      </PressableScale>
      <T size={17} weight="700" style={{ minWidth: 28, textAlign: 'center' }}>
        {value}
      </T>
      <PressableScale onPress={() => onChange(Math.min(max, value + 1))} disabled={value >= max} accessibilityLabel={`More ${label}`} style={styles.stepBtn}>
        <Ionicons name="add" size={20} color={C.ink} />
      </PressableScale>
    </View>
  );
}

// ---------- states ----------

export function Loading({ label = 'Loading' }: { label?: string }) {
  return (
    <View style={styles.center} accessibilityLabel={label}>
      <ActivityIndicator size="large" color={C.blue} />
    </View>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <View style={[styles.center, { gap: 14 }]}>
      <View style={[styles.iconCircle, { backgroundColor: C.redSoft }]}>
        <Ionicons name="cloud-offline-outline" size={28} color={C.red} />
      </View>
      <T size={15} color={C.muted} style={{ textAlign: 'center', maxWidth: 300 }}>
        {message}
      </T>
      {onRetry ? <Button title="Try again" kind="ghost" onPress={onRetry} style={{ paddingHorizontal: 28 }} /> : null}
    </View>
  );
}

export function Empty({ icon, title, body, action }: { icon: IconName; title: string; body: string; action?: ReactNode }) {
  return (
    <FadeIn style={[styles.center, { gap: 10 }]}>
      <View style={[styles.iconCircle, { backgroundColor: C.soft }]}>
        <Ionicons name={icon} size={28} color={C.blue} />
      </View>
      <H3>{title}</H3>
      <T color={C.muted} style={{ textAlign: 'center', maxWidth: 300 }}>
        {body}
      </T>
      {action}
    </FadeIn>
  );
}

// ---------- pictures ----------

/** A photo if there is one, otherwise a calm gradient scene in the place's colours. */
export function Scene({ uri, seed, style, children }: { uri?: string | null; seed?: string | null; style?: StyleProp<ViewStyle>; children?: ReactNode }) {
  const [a, b, c] = palette(seed);
  return (
    <View style={[{ overflow: 'hidden', backgroundColor: b }, style]}>
      {uri ? (
        <Image source={{ uri }} style={StyleSheet.absoluteFill} resizeMode="cover" accessibilityIgnoresInvertColors />
      ) : (
        <>
          <LinearGradient colors={[a, b, c]} style={StyleSheet.absoluteFill} />
          <View style={styles.sun} />
          <View style={[styles.hill, { backgroundColor: a, opacity: 0.35, left: -60, bottom: -150 }]} />
          <View style={[styles.hill, { backgroundColor: a, opacity: 0.55, right: -80, bottom: -170, width: 360 }]} />
        </>
      )}
      {children}
    </View>
  );
}

export function FitBadge({ fit }: { fit: number | null }) {
  if (fit == null) return null;
  return (
    <View style={styles.fit}>
      <T size={12} weight="700" color={C.blueDark}>
        {fit}% fit for you
      </T>
    </View>
  );
}

export function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <View style={styles.row}>
      <T color={C.muted} style={{ flexShrink: 1 }}>
        {label}
      </T>
      <T weight={strong ? '700' : '500'} style={{ textAlign: 'right', flexShrink: 1 }}>
        {value}
      </T>
    </View>
  );
}

const styles = StyleSheet.create({
  glassWrap: { overflow: 'hidden', borderRadius: 999, borderWidth: 1, borderColor: 'rgba(255,255,255,0.8)' },
  bottomBar: { position: 'absolute', left: 12, right: 12, height: 76 },
  bottomBarInner: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingLeft: 22, paddingRight: 10 },
  card: { backgroundColor: C.white, borderRadius: 20 },
  button: { height: 56, borderRadius: 999, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, paddingHorizontal: 24 },
  buttonGlow: Platform.select<ViewStyle>({
    ios: { shadowColor: C.blue, shadowOpacity: 0.35, shadowRadius: 14, shadowOffset: { width: 0, height: 8 } },
    default: { elevation: 6 },
  }) as ViewStyle,
  pill: {
    height: 38,
    paddingHorizontal: 14,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: C.line,
    backgroundColor: C.white,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  round: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  roundLight: { backgroundColor: 'rgba(255,255,255,0.28)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.5)' },
  roundWhite: { backgroundColor: C.white },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: '#F1F5F9', borderRadius: 999, padding: 4 },
  stepBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: C.white, alignItems: 'center', justifyContent: 'center' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 60, paddingHorizontal: 24 },
  iconCircle: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center' },
  sun: { position: 'absolute', right: 40, top: '28%', width: 56, height: 56, borderRadius: 28, backgroundColor: '#FFF7ED', opacity: 0.85 },
  hill: { position: 'absolute', width: 320, height: 300, borderRadius: 160 },
  fit: { alignSelf: 'flex-start', paddingHorizontal: 10, height: 24, borderRadius: 999, backgroundColor: C.soft, justifyContent: 'center' },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12, paddingVertical: 13, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line },
});

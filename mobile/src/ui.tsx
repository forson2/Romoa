import { Ionicons } from '@expo/vector-icons';
import { BlurView } from 'expo-blur';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from './Gradient';
import { type ComponentProps, type ReactNode, type Ref, createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  ActivityIndicator,
  Animated,
  Easing,
  Image,
  LayoutAnimation,
  Platform,
  Pressable,
  type PressableProps,
  RefreshControl,
  ScrollView,
  type StyleProp,
  UIManager,
  StyleSheet,
  Text,
  type TextStyle,
  View,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { palette } from './format';
import { fontFile, useFamily } from './fonts';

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

// ---------- touch feedback ----------
// How much the phone vibrates:
//   'off'       never
//   'important' only when something happens: adding to a plan, saving, booking, success, errors, SOS
//   'all'       also a light buzz on every button and chip
const FEEL = 'important' as 'off' | 'important' | 'all';

const buzz = (p: () => Promise<void>, level: 'light' | 'strong') => {
  if (FEEL === 'off' || (FEEL === 'important' && level === 'light')) return;
  p().catch(() => undefined);
};
export const haptic = {
  /** Every button and chip. */
  tap: () => buzz(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light), 'light'),
  /** Switching a tab or a toggle. */
  select: () => buzz(() => Haptics.selectionAsync(), 'light'),
  /** Adding something, saving, booking. */
  firm: () => buzz(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium), 'strong'),
  success: () => buzz(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success), 'strong'),
  warning: () => buzz(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning), 'strong'),
  error: () => buzz(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error), 'strong'),
};
export const tap = haptic.tap;

// Only the old Android renderer needs this switch; the new one animates layout changes already.
const fabric = (globalThis as { nativeFabricUIManager?: unknown }).nativeFabricUIManager != null;
if (Platform.OS === 'android' && !fabric && UIManager.setLayoutAnimationEnabledExperimental) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

/** Call just before a state change that adds, removes or resizes things, so it glides instead of jumping. */
export function smooth(duration = 240) {
  LayoutAnimation.configureNext({
    duration,
    create: { type: LayoutAnimation.Types.easeInEaseOut, property: LayoutAnimation.Properties.opacity },
    update: { type: LayoutAnimation.Types.easeInEaseOut },
    delete: { type: LayoutAnimation.Types.easeInEaseOut, property: LayoutAnimation.Properties.opacity },
  });
}

// ---------- motion ----------

/** Fades and lifts its children into place. Use `index` to stagger a list. */
// ---------- motion ----------
/** True when the phone's Reduce Motion setting is on: things then appear in place instead of moving. */
let calm = false;
AccessibilityInfo.isReduceMotionEnabled()
  .then((v) => {
    calm = v;
  })
  .catch(() => undefined);
AccessibilityInfo.addEventListener('reduceMotionChanged', (v) => {
  calm = v;
});
export const reduceMotion = () => calm;

export function FadeIn({ children, index = 0, delay, rise = 18, style }: { children: ReactNode; index?: number; delay?: number; rise?: number; style?: StyleProp<ViewStyle> }) {
  const v = useRef(new Animated.Value(calm ? 1 : 0)).current;
  useEffect(() => {
    if (calm) return;
    Animated.timing(v, {
      toValue: 1,
      duration: 520,
      delay: delay ?? Math.min(index, 10) * 60,
      easing: Easing.bezier(0.23, 1, 0.32, 1),
      useNativeDriver: true,
    }).start();
  }, [v, index, delay]);
  return (
    <Animated.View
      style={[style, { opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [rise, 0] }) }] }]}
    >
      {children}
    </Animated.View>
  );
}

/** A pressable that springs down slightly and buzzes lightly when touched. */
export function PressableScale({
  children,
  style,
  outerStyle,
  haptic: feel = 'tap',
  scaleTo = 0.96,
  onPress,
  disabled,
  ...rest
}: Omit<PressableProps, 'style' | 'children'> & {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  /** Layout for the touch area itself, e.g. { flex: 1 } inside a row. */
  outerStyle?: StyleProp<ViewStyle>;
  /** Which buzz to give; false for none. */
  haptic?: boolean | 'tap' | 'select' | 'firm';
  /** How far it shrinks while held (big cards shrink less). */
  scaleTo?: number;
}) {
  const scale = useRef(new Animated.Value(1)).current;
  const to = (value: number) =>
    Animated.spring(scale, {
      toValue: value,
      useNativeDriver: true,
      speed: value === 1 ? 22 : 48,
      bounciness: value === 1 ? 7 : 0,
    }).start();
  return (
    <Pressable
      {...rest}
      style={outerStyle}
      disabled={disabled}
      onPressIn={() => to(scaleTo)}
      onPressOut={() => to(1)}
      onPress={(e) => {
        if (feel) (feel === true ? haptic.tap : haptic[feel])();
        onPress?.(e);
      }}
    >
      <Animated.View style={[style, { transform: [{ scale }] }, disabled ? { opacity: 0.5 } : null]}>{children}</Animated.View>
    </Pressable>
  );
}

/** A number that counts smoothly to its new value. */
export function useCountTo(target: number, duration = 450, fromZero = false): number {
  const v = useRef(new Animated.Value(fromZero && !calm ? 0 : target)).current;
  const [shown, setShown] = useState(fromZero && !calm ? 0 : target);
  useEffect(() => {
    if (calm) {
      v.setValue(target);
      setShown(target);
      return;
    }
    const id = v.addListener(({ value }) => setShown(Math.round(value)));
    Animated.timing(v, { toValue: target, duration, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start();
    return () => v.removeListener(id);
  }, [target, duration, v]);
  return shown;
}

/** A row of options with a highlight that slides to the chosen one. */
export function Segmented<K extends string>({
  options,
  value,
  onChange,
  style,
}: {
  options: { key: K; label: string; icon?: IconName }[];
  value: K;
  onChange: (k: K) => void;
  style?: StyleProp<ViewStyle>;
}) {
  const [w, setW] = useState(0);
  const index = Math.max(0, options.findIndex((o) => o.key === value));
  const x = useRef(new Animated.Value(index)).current;
  useEffect(() => {
    Animated.spring(x, { toValue: index, useNativeDriver: true, speed: 20, bounciness: 5 }).start();
  }, [index, x]);
  const slot = w > 0 ? (w - 8) / options.length : 0;
  return (
    <View style={[styles.seg, style]} onLayout={(e) => setW(e.nativeEvent.layout.width)} accessibilityRole="tablist">
      {slot > 0 ? (
        <Animated.View style={[styles.segThumb, shadow, { width: slot, transform: [{ translateX: Animated.multiply(x, slot) }] }]} />
      ) : null}
      {options.map((o) => {
        const on = o.key === value;
        return (
          <Pressable
            key={o.key}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            accessibilityLabel={o.label}
            onPress={() => {
              if (on) return;
              haptic.select();
              onChange(o.key);
            }}
            style={styles.segItem}
          >
            {o.icon ? <Ionicons name={o.icon} size={17} color={on ? C.primary : C.faint} /> : null}
            <T size={13} weight="700" color={on ? C.ink : C.faint} lines={1}>
              {o.label}
            </T>
          </Pressable>
        );
      })}
    </View>
  );
}

/** A small rounded choice, used for filters. Dark when on unless a tone is given. */
/** Labels without emoji or leading tick marks: "🧒 Kid friendly" → "Kid friendly". */
export function cleanLabel(label: string): string {
  return label
    .replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\u{FE0F}\u{200D}\u{20E3}\u{E0020}-\u{E007F}]/gu, '')
    .replace(/^[\s✓＋+]+(?=\S)/, (m) => (m.includes('＋') || m.includes('+') ? '+ ' : ''))
    .replace(/\s{2,}/g, ' ')
    .trim();
}

export function Chip({
  label,
  on = false,
  onPress,
  icon,
  dot,
  tone = 'dark',
  small,
}: {
  label: string;
  on?: boolean;
  onPress: () => void;
  icon?: IconName;
  dot?: string;
  tone?: 'dark' | 'blue' | 'amber';
  small?: boolean;
}) {
  // Chosen chips are navy with a tick, whatever the tone. Emoji are dropped from labels: Romoa uses line icons only.
  void tone;
  const text = cleanLabel(label);
  return (
    <PressableScale
      onPress={onPress}
      haptic="select"
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      accessibilityLabel={text}
      style={[styles.chip, small ? styles.chipSmall : null, on ? { backgroundColor: C.ink, borderColor: C.ink } : null]}
    >
      {dot ? <View style={[styles.chipDot, { backgroundColor: on ? C.white : dot }]} /> : null}
      {icon ? <Ionicons name={icon} size={15} color={on ? C.white : C.ink} /> : on ? <Ionicons name="checkmark" size={13} color={C.white} /> : null}
      <T size={small ? 12 : 13} weight="600" color={on ? C.white : C.ink}>
        {text}
      </T>
    </PressableScale>
  );
}

// ---------- toasts ----------
type ToastKind = 'ok' | 'info' | 'error';
const ToastContext = createContext<(message: string, kind?: ToastKind) => void>(() => undefined);
export const useToast = () => useContext(ToastContext);

/** Short messages that slide in from the top, e.g. "Added to Day 2". */
export function ToastProvider({ children }: { children: ReactNode }) {
  const insets = useSafeAreaInsets();
  const [msg, setMsg] = useState<{ text: string; kind: ToastKind; id: number } | null>(null);
  const y = useRef(new Animated.Value(0)).current;
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const show = useCallback(
    (text: string, kind: ToastKind = 'ok') => {
      if (timer.current) clearTimeout(timer.current);
      setMsg({ text, kind, id: Date.now() });
      if (kind === 'error') haptic.error();
      y.setValue(0);
      Animated.spring(y, { toValue: 1, useNativeDriver: true, speed: 16, bounciness: 6 }).start();
      timer.current = setTimeout(() => {
        Animated.timing(y, { toValue: 0, duration: 220, easing: Easing.in(Easing.cubic), useNativeDriver: true }).start(() => setMsg(null));
      }, 2200);
    },
    [y],
  );
  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  const icon: IconName = msg?.kind === 'error' ? 'alert-circle' : msg?.kind === 'info' ? 'information-circle' : 'checkmark-circle';
  const tint = msg?.kind === 'error' ? C.red : msg?.kind === 'info' ? C.primary : C.green;
  return (
    <ToastContext.Provider value={show}>
      {children}
      {msg ? (
        <Animated.View
          pointerEvents="none"
          accessibilityLiveRegion="polite"
          style={[
            styles.toast,
            shadowLg,
            {
              top: insets.top + 8,
              opacity: y,
              transform: [{ translateY: y.interpolate({ inputRange: [0, 1], outputRange: [-24, 0] }) }, { scale: y.interpolate({ inputRange: [0, 1], outputRange: [0.96, 1] }) }],
            },
          ]}
        >
          <Ionicons name={icon} size={20} color={tint} />
          <T size={14} weight="600" style={{ flex: 1 }} lines={2}>
            {msg.text}
          </T>
        </Animated.View>
      ) : null}
    </ToastContext.Provider>
  );
}

/** A grey shimmer block shown while something loads. */
export function Skeleton({ style }: { style?: StyleProp<ViewStyle> }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(v, { toValue: 1, duration: 700, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
        Animated.timing(v, { toValue: 0, duration: 700, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      ]),
    );
    if (!calm) loop.start();
    return () => loop.stop();
  }, [v]);
  return <Animated.View style={[{ backgroundColor: '#E2E8F0', borderRadius: 16, opacity: v.interpolate({ inputRange: [0, 1], outputRange: [0.55, 1] }) }, style]} />;
}

// ---------- layout ----------

export function Screen({
  children,
  refreshing,
  onRefresh,
  padTop = true,
  bottomSpace = 120,
  background = C.bg,
  scrollRef,
}: {
  children: ReactNode;
  refreshing?: boolean;
  onRefresh?: () => void;
  padTop?: boolean;
  bottomSpace?: number;
  background?: string;
  /** Lets a page scroll itself, for example back to the top. */
  scrollRef?: Ref<ScrollView>;
}) {
  const insets = useSafeAreaInsets();
  return (
    <ScrollView
      ref={scrollRef}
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
  weight?: '400' | '500' | '600' | '700' | '800';
  color?: string;
  lines?: number;
}) {
  const family = useFamily();
  // A weight set in style (like fontWeight: '800') picks the matching font file too.
  const flat = StyleSheet.flatten(style) as TextStyle | undefined;
  const w = (flat?.fontWeight as string | undefined) ?? weight;
  const file = fontFile(family, w);
  return (
    <Text
      numberOfLines={lines}
      style={[{ fontSize: size, fontWeight: weight, color, lineHeight: Math.round(size * 1.38) }, style, file ? { fontFamily: file, fontWeight: undefined } : null]}
    >
      {children}
    </Text>
  );
}

export const H1 = ({ children, color }: { children: ReactNode; color?: string }) => (
  <T size={30} weight="800" color={color} style={{ letterSpacing: -0.9, lineHeight: 36 }}>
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
  // The boards use dark main buttons.
  const bg = { primary: C.ink, ghost: C.white, danger: C.red, dark: C.ink }[kind];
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
        kind === 'ghost' ? { borderWidth: 1, borderColor: C.line } : null,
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
      <Ionicons name={icon} size={20} color={C.ink} />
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
  roundLight: { backgroundColor: 'rgba(255,255,255,0.94)' },
  roundWhite: { backgroundColor: C.white },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: '#F1F5F9', borderRadius: 999, padding: 4 },
  stepBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: C.white, alignItems: 'center', justifyContent: 'center' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 60, paddingHorizontal: 24 },
  iconCircle: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center' },
  sun: { position: 'absolute', right: 40, top: '28%', width: 56, height: 56, borderRadius: 28, backgroundColor: '#FFF7ED', opacity: 0.85 },
  hill: { position: 'absolute', width: 320, height: 300, borderRadius: 160 },
  seg: { flexDirection: 'row', padding: 4, borderRadius: 16, backgroundColor: '#E2E8F0' },
  segThumb: { position: 'absolute', left: 4, top: 4, bottom: 4, borderRadius: 13, backgroundColor: C.white },
  segItem: { flex: 1, minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingHorizontal: 4 },
  chip: {
    height: 36,
    paddingHorizontal: 12,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: C.line,
    backgroundColor: C.white,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  chipSmall: { height: 32, paddingHorizontal: 10, borderRadius: 10 },
  chipDot: { width: 8, height: 8, borderRadius: 4 },
  toast: {
    position: 'absolute',
    left: 16,
    right: 16,
    minHeight: 52,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 18,
    backgroundColor: C.white,
    borderWidth: 1,
    borderColor: C.line,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  fit: { alignSelf: 'flex-start', paddingHorizontal: 10, height: 24, borderRadius: 999, backgroundColor: C.soft, justifyContent: 'center' },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12, paddingVertical: 13, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line },
});


/** A number that counts up when it first shows and whenever it changes, e.g. "12" or "$1,240". */
export function CountUp({ value, format = (n) => String(n), size = 20, color = C.ink }: { value: number; format?: (n: number) => string; size?: number; color?: string }) {
  const shown = useCountTo(value, 700, true);
  return (
    <T size={size} weight="700" color={color}>
      {format(shown)}
    </T>
  );
}

/** Wiggles its child once each time `count` goes up: for a bell or a badge when something new arrives. */
export function Nudge({ count, children }: { count: number; children: ReactNode }) {
  const v = useRef(new Animated.Value(0)).current;
  const last = useRef(count);
  useEffect(() => {
    if (count > last.current && !calm) {
      v.setValue(0);
      Animated.sequence([
        Animated.timing(v, { toValue: 1, duration: 90, useNativeDriver: true }),
        Animated.timing(v, { toValue: -1, duration: 120, useNativeDriver: true }),
        Animated.timing(v, { toValue: 0.6, duration: 100, useNativeDriver: true }),
        Animated.spring(v, { toValue: 0, useNativeDriver: true, bounciness: 14, speed: 14 }),
      ]).start();
    }
    last.current = count;
  }, [count, v]);
  return (
    <Animated.View
      style={{
        transform: [
          { rotate: v.interpolate({ inputRange: [-1, 1], outputRange: ['-14deg', '14deg'] }) },
          { scale: v.interpolate({ inputRange: [-1, 0, 1], outputRange: [1.08, 1, 1.08] }) },
        ],
      }}
    >
      {children}
    </Animated.View>
  );
}

/** A back button with the title beside it, as on the boards' secondary screens. */
export function BackTitle({ title, sub, onBack, right }: { title: string; sub?: string; onBack: () => void; right?: ReactNode }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <RoundButton icon="chevron-back" label="Back" onPress={onBack} />
      <View style={{ flex: 1 }}>
        <T size={26} weight="800" style={{ letterSpacing: -0.6, lineHeight: 30 }}>
          {title}
        </T>
        {sub ? (
          <T size={13} color={C.faint} lines={2}>
            {sub}
          </T>
        ) : null}
      </View>
      {right}
    </View>
  );
}

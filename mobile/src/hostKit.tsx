/** Pieces every Romoa Host page uses, drawn from the boards: back row, small caps label, white card, buttons, chips, steppers. */
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import { type ReactNode, useEffect, useRef } from 'react';
import { Animated, Easing, KeyboardAvoidingView, Platform, Pressable, type StyleProp, StyleSheet, TextInput, type TextInputProps, View, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useBiz } from './business';
import { fontFile } from './fonts';
import { H as C } from './host';
import { type IconName, PressableScale, T, haptic, reduceMotion } from './ui';

export const INK3 = '#7A808C';
export const HAIR = '#F0EEEA';
export const AMBER = '#C86A12';

export const goBack = (home: string) => (router.canGoBack() ? router.back() : router.replace(home as never));

/** Round back button, the page's name beside it, and one thing on the right. */
export function BackRow({ title, home = '/business', right }: { title: string; home?: string; right?: ReactNode }) {
  return (
    <View style={styles.backRow}>
      <PressableScale onPress={() => goBack(home)} accessibilityRole="button" accessibilityLabel="Back" style={styles.round}>
        <Ionicons name="chevron-back" size={19} color={C.ink} />
      </PressableScale>
      <T size={15} weight="600" color={C.body} lines={1} style={{ flex: 1 }}>
        {title}
      </T>
      {right}
    </View>
  );
}

export function RoundIcon({ icon, label, onPress, dot }: { icon: IconName; label: string; onPress: () => void; dot?: boolean }) {
  return (
    <PressableScale onPress={onPress} accessibilityRole="button" accessibilityLabel={label} style={styles.round}>
      <Ionicons name={icon} size={19} color={C.ink} />
      {dot ? <View style={styles.dot} /> : null}
    </PressableScale>
  );
}

/** The stay's name in a small pill, on top of the main pages. */
export function StayPill() {
  const { me } = useBiz();
  const name = me?.business_name || 'Your stay';
  return (
    <View style={styles.pill}>
      <View style={styles.pillLogo}>
        <T size={10} weight="700" color={C.white}>
          {name.split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase()}
        </T>
      </View>
      <T size={13} weight="600" lines={1}>
        {name}
      </T>
    </View>
  );
}

/** Small grey capitals above a group, with an optional note or link on the right. */
export function Label({ children, right, onRight, rightColor }: { children: string; right?: string; onRight?: () => void; rightColor?: string }) {
  return (
    <View style={styles.labelRow}>
      <T size={12} weight="600" color={INK3} style={{ letterSpacing: 0.9 }}>
        {children.toUpperCase()}
      </T>
      {right ? (
        <Pressable onPress={onRight} disabled={!onRight} hitSlop={8} accessibilityRole={onRight ? 'link' : undefined}>
          <T size={12.5} weight={onRight ? '600' : '400'} color={rightColor ?? (onRight ? C.primary : INK3)}>
            {right}
          </T>
        </Pressable>
      ) : null}
    </View>
  );
}

export function HCard({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

/** One line inside a card; the last one has no line under it. */
export function Line({ children, last, style }: { children: ReactNode; last?: boolean; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.line, last ? { borderBottomWidth: 0 } : null, style]}>{children}</View>;
}

export function HButton({
  title,
  onPress,
  kind = 'main',
  icon,
  busy,
  disabled,
  small,
  outer,
}: {
  title: string;
  onPress: () => void;
  kind?: 'main' | 'plain' | 'danger' | 'done';
  icon?: IconName;
  busy?: boolean;
  disabled?: boolean;
  small?: boolean;
  outer?: StyleProp<ViewStyle>;
}) {
  const bg = { main: C.primary, plain: C.white, danger: C.white, done: C.green }[kind];
  const ink = { main: C.white, plain: C.ink, danger: C.red, done: C.white }[kind];
  const line = { main: C.primary, plain: C.edge, danger: '#EBC7C7', done: C.green }[kind];
  return (
    <PressableScale
      onPress={onPress}
      disabled={disabled || busy}
      accessibilityRole="button"
      accessibilityLabel={title}
      outerStyle={outer}
      style={[styles.btn, small ? styles.btnSmall : null, { backgroundColor: bg, borderColor: line }]}
    >
      {icon ? <Ionicons name={icon} size={17} color={ink} /> : null}
      <T size={small ? 13.5 : 15} weight="600" color={ink} lines={1}>
        {busy ? 'One moment…' : title}
      </T>
    </PressableScale>
  );
}

/** A choice you can turn on and off: dark ink when on. */
export function HChip({ label, on, onPress, small }: { label: string; on: boolean; onPress: () => void; small?: boolean }) {
  return (
    <PressableScale
      onPress={onPress}
      haptic="select"
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      style={[styles.chip, small ? styles.chipSmall : null, on ? { backgroundColor: C.ink, borderColor: C.ink } : null]}
    >
      <T size={small ? 13 : 13.5} weight={small ? '600' : '500'} color={on ? C.white : C.ink}>
        {label}
      </T>
    </PressableScale>
  );
}

export function HSwitch({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <Pressable
      onPress={() => {
        haptic.select();
        onChange(!on);
      }}
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: on }}
      hitSlop={9}
      style={[styles.track, { backgroundColor: on ? C.primary : C.edge, alignItems: on ? 'flex-end' : 'flex-start' }]}
    >
      <View style={styles.knob} />
    </Pressable>
  );
}

/** A name, a small note, and − value + on the right. */
export function StepLine({ title, note, value, down, up, last, width = 52 }: { title: string; note?: string; value: string; down?: () => void; up?: () => void; last?: boolean; width?: number }) {
  const btn = (icon: 'remove' | 'add', go: (() => void) | undefined, label: string) => (
    <PressableScale onPress={go} disabled={!go} haptic="select" accessibilityRole="button" accessibilityLabel={`${title}: ${label}`} style={styles.step}>
      <Ionicons name={icon} size={15} color={C.ink} />
    </PressableScale>
  );
  return (
    <Line last={last} style={{ paddingVertical: 13 }}>
      <View style={{ flex: 1, gap: 2 }}>
        <T size={15} weight="600">
          {title}
        </T>
        {note ? (
          <T size={12.5} color={INK3}>
            {note}
          </T>
        ) : null}
      </View>
      {btn('remove', down, 'less')}
      <T size={16} weight="700" style={{ width, textAlign: 'center' }}>
        {value}
      </T>
      {btn('add', up, 'more')}
    </Line>
  );
}

/** A labelled text box in the Host font. */
export function HField({ label, style, multiline, ...rest }: TextInputProps & { label?: string }) {
  return (
    <View style={{ gap: 6 }}>
      {label ? (
        <T size={13} weight="600" color={C.body}>
          {label}
        </T>
      ) : null}
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor="#8A8F99"
        multiline={multiline}
        {...rest}
        style={[styles.input, { fontFamily: fontFile('dm', '400') }, multiline ? styles.area : null, style]}
      />
    </View>
  );
}

/** One round-ended choice in a list, with a ring on the right. */
export function RadioRow({ label, note, on, onPress }: { label: string; note?: string; on: boolean; onPress: () => void }) {
  return (
    <PressableScale onPress={onPress} haptic="select" scaleTo={0.98} accessibilityRole="radio" accessibilityState={{ selected: on }} style={[styles.radio, on ? styles.radioOn : null]}>
      <View style={{ flex: 1, gap: 1 }}>
        <T size={15.5} weight="600">
          {label}
        </T>
        {note ? (
          <T size={12.5} color={INK3}>
            {note}
          </T>
        ) : null}
      </View>
      <View style={[styles.ring, on ? { borderColor: C.primary } : null]}>{on ? <View style={styles.ringDot} /> : null}</View>
    </PressableScale>
  );
}

/** A bar that grows to its share when the page opens. */
export function GrowBar({ share, color = C.primary, delay = 300 }: { share: number; color?: string; delay?: number }) {
  const v = useRef(new Animated.Value(reduceMotion() ? 1 : 0)).current;
  useEffect(() => {
    if (reduceMotion()) return;
    Animated.timing(v, { toValue: 1, duration: 600, delay, easing: Easing.bezier(0.23, 1, 0.32, 1), useNativeDriver: false }).start();
  }, [v, delay]);
  const pct = Math.max(0, Math.min(1, share)) * 100;
  return (
    <View style={styles.bar}>
      <Animated.View style={{ height: 8, borderRadius: 4, backgroundColor: color, width: v.interpolate({ inputRange: [0, 1], outputRange: ['0%', `${pct}%`] }) }} />
    </View>
  );
}

/** White bar fixed to the bottom, with the page's main button. */
export function FootBar({ children }: { children: ReactNode }) {
  const insets = useSafeAreaInsets();
  return <View style={[styles.foot, { paddingBottom: Math.max(insets.bottom, 12) + 8 }]}>{children}</View>;
}

/** Keeps the page and its bottom bar above the keyboard. */
export function KeyboardPage({ children }: { children: ReactNode }) {
  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: C.page }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      {children}
    </KeyboardAvoidingView>
  );
}

export type Picked = { data: string; type: 'image/jpeg' | 'image/png' | 'image/webp' };

/** Ask for one photo from the phone. Gives null when the person changes their mind, 'denied' without permission. */
export async function pickPhoto(): Promise<Picked | 'denied' | null> {
  const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!perm.granted) return 'denied';
  const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.6, base64: true });
  const a = res.assets?.[0];
  if (res.canceled || !a?.base64) return null;
  return { data: a.base64, type: a.mimeType === 'image/png' ? 'image/png' : a.mimeType === 'image/webp' ? 'image/webp' : 'image/jpeg' };
}

export const hostPad = { paddingHorizontal: 20, gap: 22 } as const;

const styles = StyleSheet.create({
  backRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  round: { width: 42, height: 42, borderRadius: 21, borderWidth: 1, borderColor: C.line, backgroundColor: C.white, alignItems: 'center', justifyContent: 'center' },
  dot: { position: 'absolute', top: 9, right: 10, width: 8, height: 8, borderRadius: 4, backgroundColor: AMBER },
  pill: { alignSelf: 'flex-start', height: 30, maxWidth: 260, paddingLeft: 6, paddingRight: 10, borderRadius: 15, borderWidth: 1, borderColor: C.line, backgroundColor: C.white, flexDirection: 'row', alignItems: 'center', gap: 6 },
  pillLogo: { width: 20, height: 20, borderRadius: 6, backgroundColor: C.primary, alignItems: 'center', justifyContent: 'center' },
  labelRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 8 },
  card: { borderRadius: 14, backgroundColor: C.white, borderWidth: 1, borderColor: C.line, paddingHorizontal: 16 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: HAIR },
  btn: { height: 46, paddingHorizontal: 18, borderRadius: 12, borderWidth: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7 },
  btnSmall: { height: 38, paddingHorizontal: 14 },
  chip: { height: 36, paddingHorizontal: 13, borderRadius: 18, borderWidth: 1, borderColor: C.edge, backgroundColor: C.white, justifyContent: 'center' },
  chipSmall: { height: 32, paddingHorizontal: 12, borderRadius: 16 },
  track: { width: 44, height: 26, padding: 3, borderRadius: 13, justifyContent: 'center' },
  knob: { width: 20, height: 20, borderRadius: 10, backgroundColor: C.white },
  step: { width: 32, height: 32, borderRadius: 16, borderWidth: 1, borderColor: C.edge, backgroundColor: C.white, alignItems: 'center', justifyContent: 'center' },
  input: { minHeight: 48, paddingHorizontal: 14, borderRadius: 12, borderWidth: 1, borderColor: C.edge, backgroundColor: C.white, fontSize: 15, color: C.ink },
  area: { minHeight: 88, paddingTop: 12, paddingBottom: 12, textAlignVertical: 'top', lineHeight: 21 },
  radio: { minHeight: 56, paddingHorizontal: 16, paddingVertical: 8, borderRadius: 14, borderWidth: 1.5, borderColor: C.line, backgroundColor: C.white, flexDirection: 'row', alignItems: 'center', gap: 12 },
  radioOn: { borderColor: C.primary, backgroundColor: C.soft },
  ring: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: '#C9C5BD', alignItems: 'center', justifyContent: 'center' },
  ringDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: C.primary },
  bar: { flex: 1, height: 8, borderRadius: 4, backgroundColor: '#EEECE7', overflow: 'hidden' },
  foot: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 20, paddingTop: 12, flexDirection: 'row', gap: 10, backgroundColor: C.white, borderTopWidth: 1, borderTopColor: C.line },
});

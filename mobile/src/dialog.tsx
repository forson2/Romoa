// Romoa's own pop-up for questions and messages, used instead of the phone's plain system alert.
// Call it like Alert.alert: dialog('Log out of Romoa?', 'You can log back in any time.', [buttons]).
import { Ionicons } from '@expo/vector-icons';
import { BlurView } from 'expo-blur';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, BackHandler, Easing, Modal, Platform, Pressable, StyleSheet, View } from 'react-native';

import { C, type IconName, PressableScale, T, haptic } from './ui';

export interface DialogButton {
  text: string;
  style?: 'default' | 'cancel' | 'destructive';
  onPress?: () => void;
}

interface Request {
  id: number;
  title: string;
  message?: string;
  buttons: DialogButton[];
  icon?: IconName;
}

let push: ((r: Omit<Request, 'id'>) => void) | null = null;

/** Show a dialog. With no buttons it gets a single "OK". */
export function dialog(title: string, message?: string, buttons?: DialogButton[], icon?: IconName): void {
  const req = { title, message, buttons: buttons?.length ? buttons : [{ text: 'OK' }], icon };
  if (push) push(req);
}

function iconFor(r: Request): { name: IconName; bg: string; ink: string } {
  const danger = r.buttons.some((b) => b.style === 'destructive');
  if (r.icon) return danger ? { name: r.icon, bg: '#FEF2F2', ink: '#DC2626' } : { name: r.icon, bg: C.soft, ink: C.primary };
  if (danger) return { name: 'alert-circle', bg: '#FEF2F2', ink: '#DC2626' };
  if (/could not|couldn't|failed|off\b/i.test(r.title)) return { name: 'cloud-offline-outline', bg: '#FFF7ED', ink: '#C2410C' };
  if (r.buttons.length > 1) return { name: 'help-circle-outline', bg: C.soft, ink: C.primary };
  return { name: 'information-circle-outline', bg: C.soft, ink: C.primary };
}

export function DialogHost() {
  const [queue, setQueue] = useState<Request[]>([]);
  const current = queue[0];
  const fade = useRef(new Animated.Value(0)).current;
  const scale = useRef(new Animated.Value(0.92)).current;
  const nextId = useRef(1);

  useEffect(() => {
    push = (r) => setQueue((q) => [...q, { ...r, id: nextId.current++ }]);
    return () => {
      push = null;
    };
  }, []);

  useEffect(() => {
    if (!current) return;
    fade.setValue(0);
    scale.setValue(0.92);
    Animated.parallel([
      Animated.timing(fade, { toValue: 1, duration: 180, easing: Easing.out(Easing.quad), useNativeDriver: true }),
      Animated.spring(scale, { toValue: 1, speed: 22, bounciness: 6, useNativeDriver: true }),
    ]).start();
    if (current.buttons.some((b) => b.style === 'destructive')) haptic.warning();
  }, [current?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const close = useCallback(
    (b?: DialogButton) => {
      Animated.parallel([
        Animated.timing(fade, { toValue: 0, duration: 140, useNativeDriver: true }),
        Animated.timing(scale, { toValue: 0.96, duration: 140, useNativeDriver: true }),
      ]).start(() => {
        setQueue((q) => q.slice(1));
        b?.onPress?.();
      });
    },
    [fade, scale],
  );

  // Android back button = Cancel (or the only button).
  useEffect(() => {
    if (!current) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      close(current.buttons.find((b) => b.style === 'cancel') ?? (current.buttons.length === 1 ? current.buttons[0] : undefined));
      return true;
    });
    return () => sub.remove();
  }, [current, close]);

  if (!current) return null;
  const ic = iconFor(current);
  const cancel = current.buttons.find((b) => b.style === 'cancel');
  const actions = current.buttons.filter((b) => b !== cancel);
  // Two short buttons sit side by side; anything else stacks.
  const row = current.buttons.length === 2 && current.buttons.every((b) => b.text.length <= 14);
  const ordered = row ? [...(cancel ? [cancel] : []), ...actions] : [...actions, ...(cancel ? [cancel] : [])];

  return (
    <Modal transparent visible animationType="none" statusBarTranslucent onRequestClose={() => close(cancel)}>
      <Animated.View style={[StyleSheet.absoluteFill, { opacity: fade }]}>
        {Platform.OS === 'ios' ? (
          <BlurView intensity={24} tint="dark" style={StyleSheet.absoluteFill} />
        ) : null}
        <Pressable style={[StyleSheet.absoluteFill, styles.backdrop]} onPress={() => (cancel ? close(cancel) : undefined)} accessibilityLabel="Close" />
      </Animated.View>
      <View style={styles.center} pointerEvents="box-none">
        <Animated.View style={[styles.card, { opacity: fade, transform: [{ scale }] }]} accessibilityRole="alert">
          <View style={[styles.icon, { backgroundColor: ic.bg }]}>
            <Ionicons name={ic.name} size={26} color={ic.ink} />
          </View>
          <T size={19} weight="700" style={styles.title}>
            {current.title}
          </T>
          {current.message ? (
            <T size={15} color={C.muted} style={styles.message}>
              {current.message}
            </T>
          ) : null}
          <View style={[styles.buttons, row && { flexDirection: 'row' }]}>
            {ordered.map((b) => {
              const isCancel = b === cancel;
              const danger = b.style === 'destructive';
              return (
                <PressableScale
                  key={b.text}
                  onPress={() => close(b)}
                  haptic={isCancel ? false : 'select'}
                  accessibilityRole="button"
                  accessibilityLabel={b.text}
                  // Side by side, the touch area itself must share the row; otherwise it shrinks to nothing.
                  outerStyle={row ? { flex: 1 } : { alignSelf: 'stretch' }}
                  style={[styles.btn, isCancel ? styles.cancel : danger ? styles.danger : styles.primary]}
                >
                  <T size={15} weight="700" color={isCancel ? C.ink : C.white}>
                    {b.text}
                  </T>
                </PressableScale>
              );
            })}
          </View>
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { backgroundColor: 'rgba(15,23,42,0.45)' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 28 },
  card: {
    width: '100%',
    maxWidth: 360,
    borderRadius: 28,
    backgroundColor: C.white,
    paddingHorizontal: 22,
    paddingTop: 24,
    paddingBottom: 18,
    alignItems: 'center',
    shadowColor: '#0F172A',
    shadowOpacity: 0.22,
    shadowRadius: 30,
    shadowOffset: { width: 0, height: 16 },
    elevation: 18,
  },
  icon: { width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center', marginBottom: 14 },
  title: { textAlign: 'center', lineHeight: 25 },
  message: { textAlign: 'center', lineHeight: 21, marginTop: 6 },
  buttons: { alignSelf: 'stretch', gap: 10, marginTop: 20 },
  btn: { height: 50, borderRadius: 16, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12 },
  primary: { backgroundColor: C.primary },
  danger: { backgroundColor: '#DC2626' },
  cancel: { backgroundColor: C.bg },
});

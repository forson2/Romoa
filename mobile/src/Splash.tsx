import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';

import { Logo } from './Logo';
import { T } from './ui';

const MIN_MS = 1500;

/** Full-screen animated logo. Stays up until `ready` and at least MIN_MS, then fades away. */
export function Splash({ ready, onDone }: { ready: boolean; onDone: () => void }) {
  const enter = useRef(new Animated.Value(0)).current;
  const leave = useRef(new Animated.Value(1)).current;
  const started = useRef(Date.now()).current;

  useEffect(() => {
    Animated.timing(enter, { toValue: 1, duration: 900, easing: Easing.out(Easing.back(1.6)), useNativeDriver: true }).start();
  }, [enter]);

  useEffect(() => {
    if (!ready) return;
    const wait = Math.max(0, MIN_MS - (Date.now() - started));
    const t = setTimeout(() => {
      Animated.timing(leave, { toValue: 0, duration: 450, easing: Easing.in(Easing.cubic), useNativeDriver: true }).start(() => onDone());
    }, wait);
    return () => clearTimeout(t);
  }, [ready, leave, onDone, started]);

  return (
    <Animated.View
      style={[StyleSheet.absoluteFill, { pointerEvents: 'none', opacity: leave, transform: [{ scale: leave.interpolate({ inputRange: [0, 1], outputRange: [1.08, 1] }) }] }]}
    >
      <LinearGradient colors={['#1D4ED8', '#2563EB', '#38BDF8']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.fill}>
        <View style={[styles.circle, { width: 520, height: 520, borderRadius: 260, top: -180, right: -220, backgroundColor: 'rgba(255,255,255,0.08)' }]} />
        <View style={[styles.circle, { width: 360, height: 360, borderRadius: 180, bottom: -120, left: -160, backgroundColor: 'rgba(255,255,255,0.07)' }]} />
        <Animated.View style={{ opacity: enter, transform: [{ scale: enter.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }) }] }}>
          <Logo size={96} light />
        </Animated.View>
        <Animated.View
          style={[
            styles.tag,
            { opacity: enter, transform: [{ translateY: enter.interpolate({ inputRange: [0, 1], outputRange: [16, 0] }) }] },
          ]}
        >
          <T size={16} weight="500" color="rgba(255,255,255,0.9)">
            Travel the world, your way
          </T>
        </Animated.View>
      </LinearGradient>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  tag: { position: 'absolute', bottom: 90 },
  circle: { position: 'absolute' },
});

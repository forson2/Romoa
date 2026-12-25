import { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';

import { AnimatedRouteMark, finishMark, markAnimation, useMarkSteps, useReduceMotion } from './Logo';
import { T } from './ui';

const BLUE = '#136BEA';
/** Long enough to see the route draw itself once. */
const MIN_MS = 2000;
const out = Easing.bezier(0.23, 1, 0.32, 1);

/**
 * Opening screen: the Romoa route draws itself (bottom stop, the climb, both branches, the end stops),
 * then "romoa" and the line under it slide up. It stays until the app is `ready`, then fades away.
 */
export function Splash({ ready, onDone }: { ready: boolean; onDone: () => void }) {
  const steps = useMarkSteps();
  const word = useRef(new Animated.Value(0)).current;
  const tag = useRef(new Animated.Value(0)).current;
  const leave = useRef(new Animated.Value(1)).current;
  const started = useRef(Date.now()).current;
  const still = useRef(false);

  useReduceMotion((reduce) => {
    if (reduce) {
      still.current = true;
      finishMark(steps);
      word.setValue(1);
      tag.setValue(1);
      return;
    }
    Animated.sequence([
      markAnimation(steps),
      Animated.parallel([
        Animated.timing(word, { toValue: 1, duration: 380, easing: out, useNativeDriver: true }),
        Animated.timing(tag, { toValue: 1, duration: 380, delay: 120, easing: out, useNativeDriver: true }),
      ]),
    ]).start();
  });

  useEffect(() => {
    if (!ready) return;
    const wait = Math.max(0, MIN_MS - (Date.now() - started));
    const t = setTimeout(() => {
      Animated.timing(leave, { toValue: 0, duration: still.current ? 200 : 380, easing: Easing.in(Easing.cubic), useNativeDriver: true }).start(() => onDone());
    }, wait);
    return () => clearTimeout(t);
  }, [ready, leave, onDone, started]);

  const rise = (v: Animated.Value, by: number) => ({ opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [by, 0] }) }] });

  return (
    <Animated.View
      style={[StyleSheet.absoluteFill, styles.fill, { pointerEvents: 'none', opacity: leave, transform: [{ scale: leave.interpolate({ inputRange: [0, 1], outputRange: [1.04, 1] }) }] }]}
    >
      <View style={styles.center}>
        <AnimatedRouteMark size={120} color="#FFFFFF" fill={BLUE} steps={steps} />
        <Animated.View style={[{ marginTop: 22 }, rise(word, 14)]}>
          <T size={46} weight="700" color="#FFFFFF" style={{ letterSpacing: -1.6, lineHeight: 52 }}>
            romoa
          </T>
        </Animated.View>
      </View>
      <Animated.View style={[styles.tag, rise(tag, 10)]}>
        <T size={16} weight="500" color="rgba(255,255,255,0.88)">
          Travel the world, your way
        </T>
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  fill: { backgroundColor: BLUE, alignItems: 'center', justifyContent: 'center' },
  center: { alignItems: 'center' },
  tag: { position: 'absolute', bottom: 90 },
});

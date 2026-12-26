import { useEffect, useRef } from 'react';
import { AccessibilityInfo, Animated, Easing } from 'react-native';
import { Path } from 'react-native-svg';

const APath = Animated.createAnimatedComponent(Path);

/**
 * A line that draws itself, like a pen, once the screen opens.
 * `length` only needs to be at least the real length of the line.
 */
export function DrawPath({ d, delay = 0, duration = 1600, length = 3000, ...rest }: { d: string; delay?: number; duration?: number; length?: number; stroke: string; strokeWidth: number; fill?: string; strokeLinecap?: 'round'; strokeLinejoin?: 'round' }) {
  const v = useRef(new Animated.Value(length)).current;
  useEffect(() => {
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled().then((reduce) => {
      if (!alive) return;
      if (reduce) v.setValue(0);
      else Animated.timing(v, { toValue: 0, duration, delay, easing: Easing.bezier(0.45, 0, 0.25, 1), useNativeDriver: false }).start();
    });
    return () => {
      alive = false;
    };
  }, [v, delay, duration]);
  return <APath d={d} fill={rest.fill ?? 'none'} strokeDasharray={[length, length]} strokeDashoffset={v} {...rest} />;
}

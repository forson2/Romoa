// Romoa does not use decorative gradients. This stands in for expo-linear-gradient:
// a plain colour fill, except for see-through fades over photos (kept so white text stays readable).
import { LinearGradient as RealGradient } from 'expo-linear-gradient';
import type { ReactNode } from 'react';
import { type StyleProp, View, type ViewStyle } from 'react-native';

type Point = { x: number; y: number };
type Props = {
  colors: readonly string[];
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
  start?: Point;
  end?: Point;
  locations?: readonly number[];
  pointerEvents?: 'box-none' | 'none' | 'box-only' | 'auto';
};

const seeThrough = (c: unknown) => typeof c === 'string' && (c === 'transparent' || /^rgba\(/i.test(c) || /^#([0-9a-f]{4}|[0-9a-f]{8})$/i.test(c));

export function LinearGradient({ colors, style, children, ...rest }: Props) {
  const list = colors as readonly unknown[];
  if (list.some(seeThrough)) {
    return (
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      <RealGradient colors={colors as any} style={style} {...(rest as object)}>
        {children}
      </RealGradient>
    );
  }
  return (
    <View style={[style, { backgroundColor: String(list[0]) }]} pointerEvents={rest.pointerEvents}>
      {children}
    </View>
  );
}

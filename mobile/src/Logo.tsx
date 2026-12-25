import { useEffect, useRef, type ReactNode } from 'react';
import { AccessibilityInfo, Animated, Easing, View } from 'react-native';

import { C, T } from './ui';

/*
 * The Romoa mark (S1): a little route map that spells "r".
 * A stop at the bottom, a line climbing up, then a short branch left and a long curve right,
 * each ending at a stop. Drawn on a 48 x 48 grid and built from plain views, so no extra
 * drawing library is needed.
 */

type Box = { x: number; y: number; w: number; h: number };
type Anim = Animated.Value | Animated.AnimatedInterpolation<number>;

/** Where each piece sits on the 48 grid. Line width 5, rings 3 thick. */
const G = {
  line: 5,
  stem: { x: 17.5, y: 23, w: 5, h: 15.5 },
  right: { x: 17.5, y: 6, w: 18.2, h: 20, r: 15 },
  left: { x: 9, y: 14, w: 13.5, h: 12, r: 10.5 },
  ring: { r: 5.3, b: 3 },
  stops: { bottom: [20, 42.4], left: [6, 16.5], right: [39.5, 8.4] } as Record<string, [number, number]>,
};

const scaleBox = (b: Box, k: number): Box => ({ x: b.x * k, y: b.y * k, w: b.w * k, h: b.h * k });

function Stem({ k, color }: { k: number; color: string }) {
  const b = scaleBox(G.stem, k);
  return <View style={{ position: 'absolute', left: 0, top: 0, width: b.w, height: b.h, backgroundColor: color, borderRadius: b.w / 2 }} />;
}

function RightArc({ k, color }: { k: number; color: string }) {
  const b = scaleBox(G.right, k);
  return (
    <View
      style={{
        position: 'absolute',
        left: 0,
        top: 0,
        width: b.w,
        height: b.h,
        borderColor: color,
        borderLeftWidth: G.line * k,
        borderTopWidth: G.line * k,
        borderTopLeftRadius: G.right.r * k,
      }}
    />
  );
}

function LeftArc({ k, color }: { k: number; color: string }) {
  const b = scaleBox(G.left, k);
  return (
    <View
      style={{
        position: 'absolute',
        left: 0,
        top: 0,
        width: b.w,
        height: b.h,
        borderColor: color,
        borderRightWidth: G.line * k,
        borderTopWidth: G.line * k,
        borderTopRightRadius: G.left.r * k,
      }}
    />
  );
}

function Ring({ k, color, fill, at, pop }: { k: number; color: string; fill: string; at: [number, number]; pop?: Anim }) {
  const d = G.ring.r * 2 * k;
  const style = {
    position: 'absolute' as const,
    left: at[0] * k - d / 2,
    top: at[1] * k - d / 2,
    width: d,
    height: d,
    borderRadius: d / 2,
    borderWidth: G.ring.b * k,
    borderColor: color,
    backgroundColor: fill,
  };
  if (!pop) return <View style={style} />;
  return <Animated.View style={[style, { opacity: pop.interpolate({ inputRange: [0, 0.3, 1], outputRange: [0, 1, 1] }), transform: [{ scale: pop }] }]} />;
}

/** Shows its child bit by bit, as if drawn: from the bottom up, or from one side. */
function Wipe({ box, dir, p, start = 0, children }: { box: Box; dir: 'up' | 'right' | 'left'; p: Anim; start?: number; children: ReactNode }) {
  const vertical = dir === 'up';
  const size = vertical ? box.h : box.w;
  const off = dir === 'right' ? -(size - start) : size - start;
  const outer = p.interpolate({ inputRange: [0, 1], outputRange: [off, 0], extrapolate: 'clamp' });
  const inner = p.interpolate({ inputRange: [0, 1], outputRange: [-off, 0], extrapolate: 'clamp' });
  const move = (v: Animated.AnimatedInterpolation<number>) => (vertical ? [{ translateY: v }] : [{ translateX: v }]);
  return (
    <Animated.View style={{ position: 'absolute', left: box.x, top: box.y, width: box.w, height: box.h, overflow: 'hidden', transform: move(outer) }}>
      <Animated.View style={{ width: box.w, height: box.h, transform: move(inner) }}>{children}</Animated.View>
    </Animated.View>
  );
}

/** The still mark. `fill` is the colour inside the rings (the background it sits on). */
export function RouteMark({ size = 48, color = C.blue, fill = C.white }: { size?: number; color?: string; fill?: string }) {
  const k = size / 48;
  const at = (b: Box) => ({ position: 'absolute' as const, left: b.x * k, top: b.y * k });
  return (
    <View style={{ width: size, height: size }} accessibilityRole="image" accessibilityLabel="Romoa">
      <View style={at(G.stem)}>
        <Stem k={k} color={color} />
      </View>
      <View style={at(G.right)}>
        <RightArc k={k} color={color} />
      </View>
      <View style={at(G.left)}>
        <LeftArc k={k} color={color} />
      </View>
      {Object.values(G.stops).map((s, i) => (
        <Ring key={i} k={k} color={color} fill={fill} at={s} />
      ))}
    </View>
  );
}

export type MarkSteps = { bottom: Animated.Value; stem: Animated.Value; branches: Animated.Value; ends: Animated.Value };

/** The mark drawing itself. Drive it with `useMarkSteps` and `playMark`. */
export function AnimatedRouteMark({ size = 96, color = C.white, fill = C.blue, steps }: { size?: number; color?: string; fill?: string; steps: MarkSteps }) {
  const k = size / 48;
  const stem = scaleBox(G.stem, k);
  const right = scaleBox(G.right, k);
  const left = scaleBox(G.left, k);
  const line = G.line * k;
  // Each branch climbs first, then turns: an upward wipe around a sideways one that starts with just the upright part showing.
  const climbR = steps.branches.interpolate({ inputRange: [0, 0.55, 1], outputRange: [0, 1, 1] });
  const turnR = steps.branches.interpolate({ inputRange: [0, 0.35, 1], outputRange: [0, 0, 1] });
  const climbL = steps.branches.interpolate({ inputRange: [0, 0.4, 1], outputRange: [0, 1, 1] });
  const turnL = steps.branches.interpolate({ inputRange: [0, 0.25, 0.8, 1], outputRange: [0, 0, 1, 1] });
  return (
    <View style={{ width: size, height: size }} accessibilityRole="image" accessibilityLabel="Romoa">
      <Wipe box={stem} dir="up" p={steps.stem}>
        <Stem k={k} color={color} />
      </Wipe>
      <Wipe box={right} dir="up" p={climbR}>
        <Wipe box={{ x: 0, y: 0, w: right.w, h: right.h }} dir="right" p={turnR} start={line}>
          <RightArc k={k} color={color} />
        </Wipe>
      </Wipe>
      <Wipe box={left} dir="up" p={climbL}>
        <Wipe box={{ x: 0, y: 0, w: left.w, h: left.h }} dir="left" p={turnL} start={line}>
          <LeftArc k={k} color={color} />
        </Wipe>
      </Wipe>
      <Ring k={k} color={color} fill={fill} at={G.stops.bottom} pop={steps.bottom} />
      <Ring k={k} color={color} fill={fill} at={G.stops.left} pop={steps.ends} />
      <Ring k={k} color={color} fill={fill} at={G.stops.right} pop={steps.ends.interpolate({ inputRange: [0, 0.25, 1], outputRange: [0, 0, 1] })} />
    </View>
  );
}

export function useMarkSteps(): MarkSteps {
  return useRef({ bottom: new Animated.Value(0), stem: new Animated.Value(0), branches: new Animated.Value(0), ends: new Animated.Value(0) }).current;
}

const out = Easing.bezier(0.23, 1, 0.32, 1);

/** Draws the route: bottom stop, the climb, both branches, then the end stops. About 1.1 s. */
export function markAnimation(s: MarkSteps) {
  const t = (v: Animated.Value, duration: number, easing = out) => Animated.timing(v, { toValue: 1, duration, easing, useNativeDriver: true });
  return Animated.sequence([
    t(s.bottom, 260, Easing.out(Easing.back(1.8))),
    t(s.stem, 280, Easing.inOut(Easing.cubic)),
    t(s.branches, 360, Easing.out(Easing.cubic)),
    t(s.ends, 300, Easing.out(Easing.back(1.6))),
  ]);
}

/** Skips straight to the finished mark (for people who turned on Reduce Motion). */
export function finishMark(s: MarkSteps) {
  Object.values(s).forEach((v) => v.setValue(1));
}

export function useReduceMotion(cb: (reduce: boolean) => void) {
  useEffect(() => {
    let live = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((r) => live && cb(r))
      .catch(() => live && cb(false));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}

/** The mark on a rounded blue tile, as the app icon. */
export function LogoMark({ size = 72, light = false }: { size?: number; light?: boolean }) {
  const bg = light ? C.white : C.blue;
  return (
    <View style={{ width: size, height: size, borderRadius: size * 0.28, backgroundColor: bg, alignItems: 'center', justifyContent: 'center' }}>
      <RouteMark size={size * 0.74} color={light ? C.blue : C.white} fill={bg} />
    </View>
  );
}

/** Mark plus the "romoa" wordmark. */
export function Logo({ size = 72, light = false }: { size?: number; light?: boolean }) {
  return (
    <View style={{ alignItems: 'center', gap: size * 0.18 }}>
      <RouteMark size={size} color={light ? C.white : C.blue} fill={light ? C.blue : C.page} />
      <T size={size * 0.46} weight="700" color={light ? C.white : C.ink} style={{ letterSpacing: -1, lineHeight: size * 0.56 }}>
        romoa
      </T>
    </View>
  );
}

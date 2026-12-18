/**
 * Welcome slides: a phone in the top half shows a real Romoa screen, and the text slides in the
 * white card below. Swipe back and forth, or tap a dot. They also move on their own every 5 seconds:
 * after a swipe or tap they wait 8 seconds, holding the text stops them, and nothing moves by itself
 * when Reduce Motion is on.
 */
import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Image, type ImageSourcePropType, type NativeScrollEvent, type NativeSyntheticEvent, Platform, Pressable, ScrollView, View, type ViewStyle } from 'react-native';

import { C, T } from './ui';

export const SLIDES: { key: string; shot: ImageSourcePropType; label: string; title: string; body: string }[] = [
  {
    key: 'fit',
    shot: require('../assets/welcome/fit.jpg'),
    label: 'Trips that fit you',
    title: 'Trips that fit\nthe way you travel.',
    body: 'Halal food, family rooms, step-free rooms, quiet places. Tell us once, and every stay we show you already fits.',
  },
  {
    key: 'book',
    shot: require('../assets/welcome/book.jpg'),
    label: 'Book within your budget',
    title: 'Book within\nyour budget.',
    body: 'Compare real prices and fit scores, and pay only for places Romoa has checked. Your money waits safely until you arrive.',
  },
  {
    key: 'planme',
    shot: require('../assets/welcome/planme.jpg'),
    label: 'You dream it, we plan it',
    title: 'You dream it,\nwe plan it.',
    body: 'Tell Romoa where, when and what you love. We turn it into an easy plan, day by day, so you just enjoy the trip.',
  },
  {
    key: 'map',
    shot: require('../assets/welcome/map.jpg'),
    label: 'Your map for the whole trip',
    title: 'Your map for\nthe whole trip.',
    body: 'Find stays, photo spots, drivers and guides around you, and see how far each one is as you explore.',
  },
  {
    key: 'today',
    shot: require('../assets/welcome/today.jpg'),
    label: 'Every travel tool, one tap away',
    title: 'Every travel tool,\none tap away.',
    body: 'Translate any chat, convert prices with Money, read Local tips, and call for help with SOS, even offline.',
  },
  {
    key: 'help',
    shot: require('../assets/welcome/help.jpg'),
    label: 'Speak like a local',
    title: 'Speak like\na local.',
    body: 'Type or speak and Romoa translates both ways, with ready phrases for taxis, food, directions and emergencies.',
  },
  {
    key: 'dest',
    shot: require('../assets/welcome/dest.jpg'),
    label: 'Know a place before you go',
    title: 'Know a place\nbefore you go.',
    body: 'See why each stay and service suits you, plus the best time to visit, prices, currency and emergency numbers.',
  },
];

/** The screenshots are 520 x 1125. */
const SHOT_RATIO = 1125 / 520;
const FRAME = 7;

const EVERY_MS = 5000;
const WAIT_AFTER_TOUCH_MS = 8000;

/** Shared slide position, so the phone and the text move together. */
export function useWelcomeSlides(width: number) {
  const x = useRef(new Animated.Value(0)).current;
  const scroller = useRef<ScrollView>(null);
  const [index, setIndexState] = useState(0);
  const at = useRef(0);
  const touched = useRef(0);
  const dragging = useRef(false);
  const [calm, setCalm] = useState(false);

  const setIndex = (i: number) => {
    at.current = i;
    setIndexState(i);
  };
  const show = (i: number) => {
    setIndex(i);
    scroller.current?.scrollTo({ x: i * width, animated: true });
  };
  /** A person moved the slides: show that one and hold off the autoplay for a moment. Wraps around at both ends. */
  const go = (i: number) => {
    touched.current = Date.now();
    show((i + SLIDES.length) % SLIDES.length);
  };

  // Respect Reduce Motion, and follow it if it changes while the screen is open.
  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setCalm).catch(() => undefined);
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setCalm);
    return () => sub.remove();
  }, []);

  useEffect(() => {
    if (calm || width <= 0) return;
    const timer = setInterval(() => {
      if (dragging.current || Date.now() - touched.current < WAIT_AFTER_TOUCH_MS) return;
      show((at.current + 1) % SLIDES.length);
    }, EVERY_MS);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [calm, width]);

  const onDragStart = () => {
    dragging.current = true;
    touched.current = Date.now();
  };
  const onDragEnd = () => {
    dragging.current = false;
    touched.current = Date.now();
  };
  return { x, scroller, index, setIndex, go, width, onDragStart, onDragEnd };
}

type Slides = ReturnType<typeof useWelcomeSlides>;

const phoneShadow = Platform.select<ViewStyle>({
  ios: { shadowColor: C.primary, shadowOpacity: 0.22, shadowRadius: 24, shadowOffset: { width: 0, height: 18 } },
  default: { elevation: 12 },
}) as ViewStyle;

/** A dark phone showing the current slide's app screen. The pictures cross-fade as you swipe. */
export function WelcomePhone({ slides, height }: { slides: Slides; height: number }) {
  const w = Math.round(height * 0.59);
  const inner = w - FRAME * 2;
  const { x, width } = slides;
  return (
    <View
      style={[{ width: w, height, padding: FRAME, borderRadius: 36, backgroundColor: C.ink }, phoneShadow]}
      accessibilityRole="image"
      accessibilityLabel={`Romoa app screen: ${SLIDES[slides.index].label}`}
    >
      <View style={{ flex: 1, borderRadius: 29, overflow: 'hidden', backgroundColor: C.bg }}>
        {SLIDES.map((s, i) => {
          const opacity = x.interpolate({
            inputRange: [(i - 1) * width, i * width, (i + 1) * width],
            outputRange: [0, 1, 0],
            extrapolate: 'clamp',
          });
          return (
            <Animated.View key={s.key} style={{ position: 'absolute', top: 0, left: 0, opacity }}>
              <Image source={s.shot} style={{ width: inner, height: inner * SHOT_RATIO }} resizeMode="cover" />
            </Animated.View>
          );
        })}
      </View>
    </View>
  );
}

/** The swipeable headline and line of text, with the dots underneath. */
export function WelcomeText({ slides }: { slides: Slides }) {
  const { x, scroller, width, setIndex, go, onDragStart, onDragEnd } = slides;
  const settle = (e: NativeSyntheticEvent<NativeScrollEvent>) => setIndex(Math.round(e.nativeEvent.contentOffset.x / width));

  return (
    <View style={{ gap: 12 }}>
      <Animated.ScrollView
        ref={scroller}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        decelerationRate="fast"
        scrollEventThrottle={16}
        onScroll={Animated.event([{ nativeEvent: { contentOffset: { x } } }], { useNativeDriver: false })}
        onTouchStart={onDragStart}
        onTouchEnd={onDragEnd}
        onScrollBeginDrag={onDragStart}
        onScrollEndDrag={onDragEnd}
        onMomentumScrollEnd={settle}
        style={{ width }}
      >
        {SLIDES.map((s) => (
          <View key={s.key} style={{ width, gap: 10, paddingRight: 8 }} accessibilityRole="summary">
            <T size={30} weight="700" style={{ letterSpacing: -1, lineHeight: 35 }}>
              {s.title}
            </T>
            <T size={15} color={C.muted} style={{ lineHeight: 22 }}>
              {s.body}
            </T>
          </View>
        ))}
      </Animated.ScrollView>

      <View style={{ flexDirection: 'row', marginLeft: -5 }} accessibilityRole="tablist">
        {SLIDES.map((s, i) => {
          const range = [(i - 1) * width, i * width, (i + 1) * width];
          const dotWidth = x.interpolate({ inputRange: range, outputRange: [6, 22, 6], extrapolate: 'clamp' });
          const color = x.interpolate({ inputRange: range, outputRange: [C.slate, C.primary, C.slate], extrapolate: 'clamp' });
          return (
            <Pressable
              key={s.key}
              onPress={() => go(i)}
              accessibilityRole="tab"
              accessibilityState={{ selected: slides.index === i }}
              accessibilityLabel={`Slide ${i + 1} of ${SLIDES.length}: ${s.label}`}
              hitSlop={{ top: 10, bottom: 10 }}
              style={{ height: 32, paddingHorizontal: 4, justifyContent: 'center' }}
            >
              <Animated.View style={{ width: dotWidth, height: 6, borderRadius: 3, backgroundColor: color }} />
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

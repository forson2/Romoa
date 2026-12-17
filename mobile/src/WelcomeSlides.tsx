/**
 * Welcome slides: a phone in the top half shows a real Romoa screen, and the text slides in the
 * white card below. Swipe the text (or tap a dot) to move; the phone picture follows the swipe.
 * No autoplay.
 */
import { useRef, useState } from 'react';
import { Animated, Image, type ImageSourcePropType, type NativeScrollEvent, type NativeSyntheticEvent, Platform, Pressable, ScrollView, View, type ViewStyle } from 'react-native';

import { C, T } from './ui';

export const SLIDES: { key: string; shot: ImageSourcePropType; title: string; body: string }[] = [
  {
    key: 'fit',
    shot: require('../assets/welcome/fit.jpg'),
    title: 'Trips that fit\nthe way you travel.',
    body: 'Halal food, family rooms, step-free rooms, quiet places. Tell us once, and every stay we show you already fits.',
  },
  {
    key: 'book',
    shot: require('../assets/welcome/book.jpg'),
    title: 'Checked by a person,\nnot a robot.',
    body: 'We check every stay, guide and driver before you can book. Your money waits with Romoa until you check in.',
  },
  {
    key: 'plan',
    shot: require('../assets/welcome/plan.jpg'),
    title: 'One plan for the\nwhole family.',
    body: 'Day by day, with bookings, notes and what it costs. Share it with everyone who is coming.',
  },
  {
    key: 'help',
    shot: require('../assets/welcome/help.jpg'),
    title: 'Help when\nyou are there.',
    body: 'Talk with the staff in your language, see fair local prices, and an SOS button that works without internet.',
  },
];

/** The screenshots are 520 x 1125. */
const SHOT_RATIO = 1125 / 520;
const FRAME = 7;

/** Shared slide position, so the phone and the text move together. */
export function useWelcomeSlides(width: number) {
  const x = useRef(new Animated.Value(0)).current;
  const scroller = useRef<ScrollView>(null);
  const [index, setIndex] = useState(0);
  const go = (i: number) => {
    const n = Math.max(0, Math.min(SLIDES.length - 1, i));
    setIndex(n);
    scroller.current?.scrollTo({ x: n * width, animated: true });
  };
  return { x, scroller, index, setIndex, go, width };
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
      accessibilityLabel={`Romoa app screen: ${SLIDES[slides.index].title.replace('\n', ' ')}`}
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
  const { x, scroller, width, setIndex, go } = slides;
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
              accessibilityLabel={`Slide ${i + 1}: ${s.title.replace('\n', ' ')}`}
              hitSlop={8}
              style={{ height: 24, paddingHorizontal: 5, justifyContent: 'center' }}
            >
              <Animated.View style={{ width: dotWidth, height: 6, borderRadius: 3, backgroundColor: color }} />
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

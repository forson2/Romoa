/** The six welcome slides: a blue illustration card, a title and a line of text. Swipe or let them play. */
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { type ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import {
  Animated,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  type ViewStyle,
  useWindowDimensions,
} from 'react-native';

import { C, T } from './ui';

const SLIDE_MS = 4000;

const cardShadow = Platform.select<ViewStyle>({
  ios: { shadowColor: C.primary, shadowOpacity: 0.18, shadowRadius: 16, shadowOffset: { width: 0, height: 16 } },
  default: { elevation: 8 },
}) as ViewStyle;

function Art({ children, circle, style }: { children: ReactNode; circle: ViewStyle; style?: ViewStyle }) {
  return (
    <LinearGradient colors={['#DBEAFE', '#BFDBFE']} start={{ x: 0.2, y: 0 }} end={{ x: 0.5, y: 1 }} style={[styles.art, style]}>
      <View style={[styles.circle, circle]} />
      {children}
    </LinearGradient>
  );
}

function Tag({ children, bg = '#EFF6FF', color = '#1E3A8A' }: { children: ReactNode; bg?: string; color?: string }) {
  return (
    <View style={{ paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8, backgroundColor: bg }}>
      <T size={11} weight="700" color={color}>
        {children}
      </T>
    </View>
  );
}

function PlanArt() {
  return (
    <Art circle={{ right: -80, top: -90 }}>
      <View style={[styles.card, { width: 260, gap: 8 }, cardShadow]}>
        <View style={styles.between}>
          <T size={14} weight="700">
            Mombasa trip
          </T>
          <Tag>Shared with 2</Tag>
        </View>
        {[
          ['DAY 1', 'Arrive & check in'],
          ['DAY 2', 'Old Town walk'],
          ['DAY 3', 'Beach day & spa'],
        ].map(([d, what]) => (
          <View key={d} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <T size={11} weight="700" color={C.primary} style={{ width: 40 }}>
              {d}
            </T>
            <T size={13} weight="600">
              {what}
            </T>
          </View>
        ))}
      </View>
    </Art>
  );
}

function NeedsArt() {
  const chips = ['Travelling with kids', 'Halal food', 'Step-free access', 'Solo woman', 'Quiet & calm', 'Vegan options'];
  return (
    <Art circle={{ left: -90, bottom: -110 }} style={{ padding: 16, alignItems: 'stretch', gap: 10 }}>
      <View style={styles.between}>
        <T size={13} weight="700" color="#1E3A8A">
          What matters to you?
        </T>
        <Tag bg={C.amberSoft} color={C.amberInk}>
          Fit For Me
        </Tag>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 7 }}>
        {chips.map((c, i) => (
          <View key={c} style={[styles.needChip, i < 2 ? { backgroundColor: C.primary } : null]}>
            <T size={12} weight="600" color={i < 2 ? C.white : C.ink} lines={1}>
              {c}
            </T>
          </View>
        ))}
      </View>
    </Art>
  );
}

function TrustArt() {
  return (
    <Art circle={{ right: -80, top: -90 }}>
      <View style={[styles.card, { width: 250, padding: 10, gap: 8, transform: [{ rotate: '-2deg' }] }, cardShadow]}>
        <LinearGradient colors={['#BAE6FD', '#38BDF8']} style={{ height: 70, borderRadius: 12 }}>
          <View style={styles.verified}>
            <Ionicons name="checkmark" size={12} color={C.primary} />
            <T size={11} weight="700" color={C.primary}>
              Verified
            </T>
          </View>
        </LinearGradient>
        <View style={styles.between}>
          <View style={{ gap: 1, flex: 1 }}>
            <T size={14} weight="700" lines={1}>
              Beach stay · Mombasa
            </T>
            <T size={11} weight="500" color={C.muted}>
              Free cancellation up to 7 days
            </T>
          </View>
          <View style={styles.fit}>
            <T size={15} weight="700" color={C.amberInk} style={{ lineHeight: 17 }}>
              100
            </T>
            <T size={8} weight="700" color={C.amberInk} style={{ lineHeight: 10 }}>
              FIT FOR ME
            </T>
          </View>
        </View>
      </View>
    </Art>
  );
}

function KnowArt() {
  return (
    <Art circle={{ left: -80, top: -100 }} style={{ gap: 10 }}>
      <View style={[styles.card, { width: 260, gap: 6 }, cardShadow]}>
        <View style={styles.between}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <View style={styles.avatar}>
              <T size={12} weight="700" color={C.white}>
                A
              </T>
            </View>
            <T size={13} weight="700">
              Amina
            </T>
          </View>
          <T size={13} weight="700" color="#B45309" style={{ letterSpacing: 1 }}>
            ★★★★★
          </T>
        </View>
        <View style={{ alignSelf: 'flex-start' }}>
          <Tag>Travelled with kids</Tag>
        </View>
        <T size={13} weight="500" color={C.body} style={{ lineHeight: 18 }}>
          “The cots were ready when we arrived.”
        </T>
      </View>
      <View style={styles.whiteTag}>
        <T size={12} weight="600">
          Local tips · money · transport · safety
        </T>
      </View>
    </Art>
  );
}

function ExperienceArt() {
  return (
    <Art circle={{ right: -90, bottom: -110 }}>
      <View style={{ width: 264, gap: 7 }}>
        <View style={[styles.row, { backgroundColor: C.amberSoft, justifyContent: 'flex-start', gap: 8 }]}>
          <Ionicons name="camera-outline" size={16} color={C.amberInk} />
          <T size={13} weight="700" color={C.amberInk}>
            Golden hour today at 18:12
          </T>
        </View>
        {['Massage & spa', 'Photographer at the spot', 'Local guide & driver'].map((s) => (
          <View key={s} style={[styles.row, cardShadow]}>
            <T size={13} weight="600">
              {s}
            </T>
            <T size={12} weight="700" color={C.primary}>
              Book
            </T>
          </View>
        ))}
      </View>
    </Art>
  );
}

function SafetyArt() {
  return (
    <Art circle={{ left: -80, top: -100 }} style={{ flexDirection: 'row', gap: 18 }}>
      <View style={styles.sosRing}>
        <View style={styles.sos}>
          <T size={20} weight="700" color={C.white} style={{ letterSpacing: 0.5 }}>
            SOS
          </T>
          <T size={10} weight="600" color={C.white}>
            hold 3s
          </T>
        </View>
      </View>
      <View style={{ gap: 8 }}>
        {['Police', 'Ambulance', 'Share location'].map((s) => (
          <View key={s} style={styles.sosChip}>
            <T size={12} weight="600">
              {s}
            </T>
          </View>
        ))}
      </View>
    </Art>
  );
}

const SLIDES: { key: string; art: () => ReactNode; title: string; body: string }[] = [
  { key: 'plan', art: PlanArt, title: 'Plan your whole journey', body: 'Stays, bookings and notes on one day-by-day plan you can share.' },
  { key: 'needs', art: NeedsArt, title: 'Find the places you really need', body: 'Tell us what matters to you, and every stay shows how well it fits.' },
  { key: 'trust', art: TrustArt, title: 'Book stays you can trust', body: 'Posted by the place itself and checked by us, with clear prices and cancellation.' },
  { key: 'know', art: KnowArt, title: 'Know a place before you go', body: 'Learn from travellers with the same needs as you, plus local tips for the trip.' },
  {
    key: 'experience',
    art: ExperienceArt,
    title: 'Live the full experience',
    body: 'Book massages, photographers and local guides, and catch the best views at the right time.',
  },
  { key: 'safety', art: SafetyArt, title: 'Help is never far away', body: 'Hold SOS to call local police or an ambulance, and share your location with family.' },
];

/** Auto-playing, swipeable slides with animated dots underneath. */
export function WelcomeCarousel() {
  const { width } = useWindowDimensions();
  const w = width - 48;
  const scroller = useRef<ScrollView>(null);
  const x = useRef(new Animated.Value(0)).current;
  const index = useRef(0);
  const [dragging, setDragging] = useState(false);
  const [restart, setRestart] = useState(0);

  const go = useCallback(
    (i: number) => {
      const n = (i + SLIDES.length) % SLIDES.length;
      index.current = n;
      scroller.current?.scrollTo({ x: n * w, animated: true });
    },
    [w],
  );

  // Play the next slide every few seconds; pause while the finger is on it.
  useEffect(() => {
    if (dragging) return;
    const t = setInterval(() => go(index.current + 1), SLIDE_MS);
    return () => clearInterval(t);
  }, [dragging, go, restart]);

  const settle = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    index.current = Math.round(e.nativeEvent.contentOffset.x / w);
    setDragging(false);
  };

  return (
    <View style={{ gap: 14 }}>
      <Animated.ScrollView
        ref={scroller}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        decelerationRate="fast"
        scrollEventThrottle={16}
        onScroll={Animated.event([{ nativeEvent: { contentOffset: { x } } }], { useNativeDriver: false })}
        onScrollBeginDrag={() => setDragging(true)}
        onMomentumScrollEnd={settle}
        style={{ width: w }}
      >
        {SLIDES.map((s) => (
          <View key={s.key} style={{ width: w, gap: 16 }} accessibilityRole="summary">
            <s.art />
            <View style={{ gap: 6 }}>
              <T size={28} weight="700" style={{ letterSpacing: -0.8, lineHeight: 34 }}>
                {s.title}
              </T>
              <T size={15} color={C.muted} style={{ lineHeight: 22 }}>
                {s.body}
              </T>
            </View>
          </View>
        ))}
      </Animated.ScrollView>

      <View style={{ flexDirection: 'row', marginLeft: -5 }}>
        {SLIDES.map((s, i) => {
          const range = [(i - 1) * w, i * w, (i + 1) * w];
          const dotWidth = x.interpolate({ inputRange: range, outputRange: [6, 24, 6], extrapolate: 'clamp' });
          const color = x.interpolate({ inputRange: range, outputRange: [C.slate, C.primary, C.slate], extrapolate: 'clamp' });
          return (
            <Pressable
              key={s.key}
              onPress={() => {
                go(i);
                setRestart((n) => n + 1);
              }}
              accessibilityRole="button"
              accessibilityLabel={`Show slide ${i + 1}: ${s.title}`}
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

const styles = StyleSheet.create({
  art: { height: 176, borderRadius: 28, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  circle: { position: 'absolute', width: 200, height: 200, borderRadius: 100, backgroundColor: 'rgba(255,255,255,0.5)' },
  card: { backgroundColor: C.white, borderRadius: 18, paddingVertical: 12, paddingHorizontal: 14 },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  needChip: { width: '48.5%', height: 32, borderRadius: 10, backgroundColor: C.white, alignItems: 'center', justifyContent: 'center' },
  verified: {
    position: 'absolute',
    top: 8,
    left: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 7,
    backgroundColor: C.white,
  },
  fit: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 10, backgroundColor: C.amberSoft, alignItems: 'center' },
  avatar: { width: 28, height: 28, borderRadius: 14, backgroundColor: C.primary, alignItems: 'center', justifyContent: 'center' },
  whiteTag: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 10, backgroundColor: C.white },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 14,
    backgroundColor: C.white,
  },
  sosRing: { width: 112, height: 112, borderRadius: 56, backgroundColor: 'rgba(220,38,38,0.14)', alignItems: 'center', justifyContent: 'center' },
  sos: { width: 84, height: 84, borderRadius: 42, backgroundColor: C.red, alignItems: 'center', justifyContent: 'center' },
  sosChip: { paddingHorizontal: 10, paddingVertical: 8, borderRadius: 12, backgroundColor: C.white },
});

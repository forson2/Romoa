import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';

import { C, T } from './ui';

/** The fit score counts up while a bar fills, so the number feels earned. */
export function FitRing({ value }: { value: number }) {
  const progress = useRef(new Animated.Value(0)).current;
  const [shown, setShown] = useState(0);

  useEffect(() => {
    progress.setValue(0);
    const id = progress.addListener(({ value: v }) => setShown(Math.round(v * value)));
    Animated.timing(progress, { toValue: 1, duration: 900, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start();
    return () => progress.removeListener(id);
  }, [progress, value]);

  return (
    <View style={styles.wrap} accessibilityLabel={`${value}% fit for you`}>
      <View style={styles.circle}>
        <T size={15} weight="700" color={C.blueDark}>
          {shown}%
        </T>
      </View>
      <View style={styles.track}>
        <Animated.View
          style={[
            styles.fill,
            { width: progress.interpolate({ inputRange: [0, 1], outputRange: ['0%', `${value}%`] }) },
          ]}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', gap: 6, width: 64 },
  circle: { width: 56, height: 56, borderRadius: 28, borderWidth: 4, borderColor: C.blue, backgroundColor: C.white, alignItems: 'center', justifyContent: 'center' },
  track: { width: 56, height: 4, borderRadius: 2, backgroundColor: C.softLine, overflow: 'hidden' },
  fill: { height: 4, backgroundColor: C.blue },
});

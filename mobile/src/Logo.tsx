import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { View } from 'react-native';

import { C, T } from './ui';

/** The Romoa mark: a glassy blue tile with a location pin. */
export function LogoMark({ size = 72, light = false }: { size?: number; light?: boolean }) {
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size * 0.3,
        overflow: 'hidden',
        borderWidth: light ? 1.5 : 0,
        borderColor: 'rgba(255,255,255,0.6)',
      }}
    >
      <LinearGradient
        colors={light ? ['rgba(255,255,255,0.95)', 'rgba(255,255,255,0.75)'] : ['#38BDF8', C.blue, C.blueDark]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}
      >
        <Ionicons name="location" size={size * 0.52} color={light ? C.blue : C.white} />
      </LinearGradient>
    </View>
  );
}

/** Mark plus the "romoa" wordmark. */
export function Logo({ size = 72, light = false }: { size?: number; light?: boolean }) {
  return (
    <View style={{ alignItems: 'center', gap: size * 0.18 }}>
      <LogoMark size={size} light={light} />
      <T size={size * 0.46} weight="700" color={light ? C.white : C.ink} style={{ letterSpacing: -1, lineHeight: size * 0.56 }}>
        romoa
      </T>
    </View>
  );
}

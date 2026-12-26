import Svg, { Circle, Path } from 'react-native-svg';
import { View } from 'react-native';

/** The Romoa mark on its blue tile, drawn as in the designs (48 grid). */
export function MarkTile({ size = 34, bg = '#2563EB', radius }: { size?: number; bg?: string; radius?: number }) {
  const icon = Math.round(size * 0.76);
  return (
    <View style={{ width: size, height: size, borderRadius: radius ?? Math.round(size * 0.32), backgroundColor: bg, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={icon} height={icon} viewBox="0 0 48 48">
        <Path d="M20 38.6V24.5c0-9 6-15.5 15.7-16M20 24.5c0-5-3-8-8.5-8H9.8" fill="none" stroke="#FFFFFF" strokeWidth={5} strokeLinecap="round" strokeLinejoin="round" />
        <Circle cx={20} cy={42.4} r={3.8} fill={bg} stroke="#FFFFFF" strokeWidth={3} />
        <Circle cx={6} cy={16.5} r={3.8} fill={bg} stroke="#FFFFFF" strokeWidth={3} />
        <Circle cx={39.5} cy={8.4} r={3.8} fill={bg} stroke="#FFFFFF" strokeWidth={3} />
      </Svg>
    </View>
  );
}

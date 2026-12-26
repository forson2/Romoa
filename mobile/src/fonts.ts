import { createContext, useContext } from 'react';
import { useFonts } from 'expo-font';
import { Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold, Inter_800ExtraBold } from '@expo-google-fonts/inter';
import { DMSans_400Regular, DMSans_500Medium, DMSans_600SemiBold, DMSans_700Bold } from '@expo-google-fonts/dm-sans';
import { PlusJakartaSans_700Bold, PlusJakartaSans_800ExtraBold } from '@expo-google-fonts/plus-jakarta-sans';

/*
 * Fonts from the designs: Inter for the traveller app and Romoa Desk, DM Sans for Romoa Host,
 * Plus Jakarta Sans only for the big welcome words. Each weight is its own font file, so the
 * text component picks the file from the weight.
 */
export type Family = 'inter' | 'dm' | 'jakarta';
export type Weight = '400' | '500' | '600' | '700' | '800';

const FILES: Record<Family, Record<Weight, string>> = {
  inter: { '400': 'Inter_400Regular', '500': 'Inter_500Medium', '600': 'Inter_600SemiBold', '700': 'Inter_700Bold', '800': 'Inter_800ExtraBold' },
  dm: { '400': 'DMSans_400Regular', '500': 'DMSans_500Medium', '600': 'DMSans_600SemiBold', '700': 'DMSans_700Bold', '800': 'DMSans_700Bold' },
  jakarta: { '400': 'Inter_400Regular', '500': 'Inter_500Medium', '600': 'Inter_600SemiBold', '700': 'PlusJakartaSans_700Bold', '800': 'PlusJakartaSans_800ExtraBold' },
};

let loaded = false;
export function useAppFonts() {
  const [ok, err] = useFonts({
    Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold, Inter_800ExtraBold,
    DMSans_400Regular, DMSans_500Medium, DMSans_600SemiBold, DMSans_700Bold,
    PlusJakartaSans_700Bold, PlusJakartaSans_800ExtraBold,
  });
  loaded = ok;
  // If the fonts fail to load the app still opens, in the phone's own font.
  return ok || !!err;
}

/** Which family the screens below use. Romoa Host sets 'dm'; everything else is Inter. */
export const FontFamily = createContext<Family>('inter');
export const useFamily = () => useContext(FontFamily);

export function fontFile(family: Family, weight: string | undefined): string | undefined {
  if (!loaded) return undefined;
  const w = (['400', '500', '600', '700', '800'].includes(String(weight)) ? String(weight) : weight === 'bold' ? '700' : '400') as Weight;
  return FILES[family][w];
}

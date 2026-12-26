import { Stack } from 'expo-router';

import { BizProvider } from '../../src/business';
import { FontFamily } from '../../src/fonts';
import { H } from '../../src/host';

// Pages opened from the Romoa Host tabs. They keep the Host font and know whose stay it is.
export default function BusinessToolsLayout() {
  return (
    <FontFamily.Provider value="dm">
      <BizProvider>
        <Stack screenOptions={{ headerShown: false, animation: 'slide_from_right', contentStyle: { backgroundColor: H.page } }} />
      </BizProvider>
    </FontFamily.Provider>
  );
}

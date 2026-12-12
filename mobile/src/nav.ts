// Stops a double tap from opening the same page twice.
// Pages take a moment to open; a second tap in that moment used to push a second copy, so Back had to be tapped twice.
import { router } from 'expo-router';

const SAME_PAGE_MS = 1000; // the same page again this soon is a double tap
const ANY_PAGE_MS = 350; // two different pages this close together is a mis-tap

let last = { key: '', at: 0 };
let patched = false;

export function guardDoubleTaps(): void {
  if (patched) return;
  patched = true;
  const push = router.push.bind(router);
  const guarded = ((href: Parameters<typeof router.push>[0], options?: Parameters<typeof router.push>[1]) => {
    const key = typeof href === 'string' ? href : JSON.stringify(href);
    const now = Date.now();
    const gap = now - last.at;
    if ((key === last.key && gap < SAME_PAGE_MS) || gap < ANY_PAGE_MS) return;
    last = { key, at: now };
    push(href, options);
  }) as typeof router.push;
  try {
    router.push = guarded;
  } catch {
    // If a future Expo Router locks this object, the app still works, just without the guard.
  }
}

// Author: RAUSHAN KUMAR CHAUDHARY
import { useSyncExternalStore } from 'react';

// Same breakpoint as Tailwind's `lg`: below it the shell is one scrolling column (AppShell).
const QUERY = '(width < 64rem)';

function subscribe(onChange: () => void) {
  const m = window.matchMedia(QUERY);
  m.addEventListener('change', onChange);
  return () => m.removeEventListener('change', onChange);
}

/** True on phones and tablets. False during server render and hydration. */
export function useIsPhone(): boolean {
  return useSyncExternalStore(subscribe, () => window.matchMedia(QUERY).matches, () => false);
}

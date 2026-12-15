// Author: RAUSHAN KUMAR CHAUDHARY
import { useSyncExternalStore } from 'react';

const noop = () => () => {};

/** False during server render and hydration, true afterwards — for browser-only values. */
export function useIsClient(): boolean {
  return useSyncExternalStore(noop, () => true, () => false);
}

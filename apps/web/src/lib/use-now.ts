// Author: RAUSHAN KUMAR CHAUDHARY
import { useSyncExternalStore } from 'react';

const TICK_MS = 30_000;
let snapshot = 0;

function subscribe(onChange: () => void) {
  const timer = setInterval(onChange, TICK_MS);
  return () => clearInterval(timer);
}

/** Current time rounded to 30 s; one stable value per tick, so React re-renders only when it changes. */
function getSnapshot() {
  const t = Math.floor(Date.now() / TICK_MS) * TICK_MS;
  if (t !== snapshot) snapshot = t;
  return snapshot;
}

/** The current time on the client (null during server render), ticking every 30 s. */
export function useNow(): Date | null {
  const t = useSyncExternalStore(subscribe, getSnapshot, () => 0);
  return t ? new Date(t) : null;
}

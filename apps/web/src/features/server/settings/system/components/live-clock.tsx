// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { useEffect, useState } from 'react';

/**
 * The server's clock, ticking in the browser: the offset between the server's
 * reading and the browser's clock at that moment is kept, so a browser with a
 * wrong clock still shows server time. Renders nothing until mounted.
 */
export function useServerClock(serverNow: string | undefined, readAt: number): Date | null {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, []);
  if (!serverNow || now == null || !readAt) return null;
  return new Date(Date.parse(serverNow) + (now - readAt));
}

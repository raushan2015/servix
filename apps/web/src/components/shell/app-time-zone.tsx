// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { ReactNode } from 'react';
import { setAppTimeZone } from '@/lib/app-time-zone';

/**
 * Hands the user's time zone to the browser (lib/app-time-zone). It is set
 * while this component renders, which is before anything inside it prints a
 * date — on the first load and whenever the layout is rendered again. An
 * inline <script> did the same on the first load only, and React reported it
 * as a script that never runs every time the layout was rendered in the browser.
 */
export function AppTimeZone({ tz, children }: { tz: string | null | undefined; children: ReactNode }) {
  setAppTimeZone(tz);
  return children;
}

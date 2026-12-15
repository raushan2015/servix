// Author: RAUSHAN KUMAR CHAUDHARY
import type { ReactNode } from 'react';
import { requireArea } from '@/lib/require-area';

export default async function SettingsAreaLayout({ children }: { children: ReactNode }) {
  await requireArea('settings');
  return children;
}

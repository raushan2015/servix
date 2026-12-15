// Author: RAUSHAN KUMAR CHAUDHARY
import type { ReactNode } from 'react';
import { requireArea } from '@/lib/require-area';

export default async function VmsAreaLayout({ children }: { children: ReactNode }) {
  await requireArea('vms');
  return children;
}

// Author: RAUSHAN KUMAR CHAUDHARY
import type { ReactNode } from 'react';
import { requireArea } from '@/lib/require-area';

export default async function StorageAreaLayout({ children }: { children: ReactNode }) {
  await requireArea('storage');
  return children;
}

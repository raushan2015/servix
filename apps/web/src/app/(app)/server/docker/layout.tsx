// Author: RAUSHAN KUMAR CHAUDHARY
import type { ReactNode } from 'react';
import { requireArea } from '@/lib/require-area';

export default async function DockerAreaLayout({ children }: { children: ReactNode }) {
  await requireArea('docker');
  return children;
}

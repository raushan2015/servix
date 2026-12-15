// Author: RAUSHAN KUMAR CHAUDHARY
import type { ReactNode } from 'react';
import { requireArea } from '@/lib/require-area';

export default async function FilesAreaLayout({ children }: { children: ReactNode }) {
  await requireArea('files');
  return children;
}

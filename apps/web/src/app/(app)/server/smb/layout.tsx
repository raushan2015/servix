// Author: RAUSHAN KUMAR CHAUDHARY
import type { ReactNode } from 'react';
import { requireArea } from '@/lib/require-area';

export default async function SmbAreaLayout({ children }: { children: ReactNode }) {
  await requireArea('smb');
  return children;
}

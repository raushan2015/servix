// Author: RAUSHAN KUMAR CHAUDHARY
import type { ReactNode } from 'react';
import { requirePermission } from '@/lib/require-permission';

export default async function SkillsLayout({ children }: { children: ReactNode }) {
  await requirePermission('server:manage');
  return children;
}

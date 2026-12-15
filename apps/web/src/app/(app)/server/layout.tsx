// Author: RAUSHAN KUMAR CHAUDHARY
import type { Me } from '@servix/types';
import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';
import { FeedbackToast } from '@/features/server/settings/components/feedback-toast';
import { serverApi } from '@/lib/server-api';

/** My Server exists only for the organization that owns this server. */
export default async function ServerLayout({ children }: { children: ReactNode }) {
  const me = await serverApi<Me>('/me');
  if (!me.permissions.includes('server:read')) notFound();
  return (
    <>
      {children}
      <FeedbackToast />
    </>
  );
}

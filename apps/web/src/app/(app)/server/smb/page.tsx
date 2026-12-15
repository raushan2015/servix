// Author: RAUSHAN KUMAR CHAUDHARY
import { HydrationBoundary } from '@tanstack/react-query';
import type { Metadata } from 'next';
import { Suspense } from 'react';
import { SmbView } from '@/features/server-smb/smb-view';
import { qk } from '@/lib/query-keys';
import { ServerQueries } from '@/lib/server-query';

export const metadata: Metadata = { title: 'SMB Shares' };

export default async function SmbSharesPage() {
  const sq = new ServerQueries();
  await sq.prefetch([[qk.smb.summary, '/server/smb']]);
  return (
    <HydrationBoundary state={sq.state()}>
      <Suspense>
        <SmbView />
      </Suspense>
    </HydrationBoundary>
  );
}

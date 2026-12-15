// Author: RAUSHAN KUMAR CHAUDHARY
import { HydrationBoundary } from '@tanstack/react-query';
import type { Metadata } from 'next';
import { Suspense } from 'react';
import { StorageView } from '@/features/server-storage/storage-view';
import { qk } from '@/lib/query-keys';
import { ServerQueries } from '@/lib/server-query';

export const metadata: Metadata = { title: 'Storage' };

export default async function StoragePage() {
  const sq = new ServerQueries();
  await sq.prefetch([[qk.storage.overview, '/server/storage']]);
  return (
    <HydrationBoundary state={sq.state()}>
      <Suspense>
        <StorageView />
      </Suspense>
    </HydrationBoundary>
  );
}

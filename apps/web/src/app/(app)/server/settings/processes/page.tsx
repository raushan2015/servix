// Author: RAUSHAN KUMAR CHAUDHARY
import { HydrationBoundary } from '@tanstack/react-query';
import type { Metadata } from 'next';
import { Suspense } from 'react';
import { ProcessesView } from '@/features/server/settings/processes/processes-view';
import { qk } from '@/lib/query-keys';
import { ServerQueries } from '@/lib/server-query';

export const metadata: Metadata = { title: 'Processes' };

export default async function ProcessesPage() {
  const sq = new ServerQueries();
  await sq.prefetch([
    [qk.processes.list, '/server/processes'],
    [qk.serverOverview, '/server/overview'],
    [qk.serverHistory('1h'), '/server/history?window=1h'],
  ]);
  return (
    <HydrationBoundary state={sq.state()}>
      <Suspense>
        <ProcessesView />
      </Suspense>
    </HydrationBoundary>
  );
}

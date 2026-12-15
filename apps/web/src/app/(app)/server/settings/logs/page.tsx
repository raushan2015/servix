// Author: RAUSHAN KUMAR CHAUDHARY
import { HydrationBoundary } from '@tanstack/react-query';
import type { Metadata } from 'next';
import { Suspense } from 'react';
import { LogsView } from '@/features/server/settings/logs/logs-view';
import { qk } from '@/lib/query-keys';
import { ServerQueries } from '@/lib/server-query';

export const metadata: Metadata = { title: 'Logs' };

export default async function LogsPage() {
  const sq = new ServerQueries();
  await sq.prefetch([
    [qk.logs.sources, '/server/logs/sources'],
    [qk.logs.stats, '/server/logs/stats'],
  ]);
  return (
    <HydrationBoundary state={sq.state()}>
      <Suspense>
        <LogsView />
      </Suspense>
    </HydrationBoundary>
  );
}

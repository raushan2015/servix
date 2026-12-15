// Author: RAUSHAN KUMAR CHAUDHARY
import { HydrationBoundary } from '@tanstack/react-query';
import type { Metadata } from 'next';
import { Suspense } from 'react';
import { ServerView } from '@/features/server/server-view';
import { qk } from '@/lib/query-keys';
import { ServerQueries } from '@/lib/server-query';

export const metadata: Metadata = { title: 'My Server' };

export default async function ServerPage() {
  const sq = new ServerQueries();
  await sq.prefetch([
    [qk.serverOverview, '/server/overview'],
    [qk.servers, '/server/servers'],
    [qk.serverHistory('1h'), '/server/history?window=1h'],
    [qk.serverActivity(6), '/server/activity?limit=6'],
  ]);
  return (
    <HydrationBoundary state={sq.state()}>
      <Suspense>
        <ServerView />
      </Suspense>
    </HydrationBoundary>
  );
}

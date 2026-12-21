// Author: RAUSHAN KUMAR CHAUDHARY
import { HydrationBoundary } from '@tanstack/react-query';
import type { Metadata } from 'next';
import { SimpleCompute } from '@/features/compute/simple/simple-compute';
import { qk } from '@/lib/query-keys';
import { ServerQueries } from '@/lib/server-query';

export const metadata: Metadata = { title: 'My servers' };

export default async function ComputeServersPage() {
  const sq = new ServerQueries();
  await sq.prefetch([
    [qk.compute.pool, '/compute/pool?refresh=0'],
  ]);
  return (
    <HydrationBoundary state={sq.state()}>
      <SimpleCompute page="servers" />
    </HydrationBoundary>
  );
}

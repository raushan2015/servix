// Author: RAUSHAN KUMAR CHAUDHARY
import { HydrationBoundary } from '@tanstack/react-query';
import type { Metadata } from 'next';
import { SimpleCompute } from '@/features/compute/simple/simple-compute';
import { qk } from '@/lib/query-keys';
import { ServerQueries } from '@/lib/server-query';

export const metadata: Metadata = { title: 'Apps' };

export default async function ComputeAppsPage() {
  const sq = new ServerQueries();
  await sq.prefetch([
    [qk.docker.containers, '/server/docker/containers'],
    [qk.compute.pool, '/compute/pool?refresh=0'],
    [qk.compute.scheduler, '/compute/scheduler'],
    [qk.compute.services, '/compute/services'],
  ]);
  return (
    <HydrationBoundary state={sq.state()}>
      <SimpleCompute page="apps" />
    </HydrationBoundary>
  );
}

// Author: RAUSHAN KUMAR CHAUDHARY
import { HydrationBoundary } from '@tanstack/react-query';
import type { Metadata } from 'next';
import { SimpleCompute } from '@/features/compute/simple/simple-compute';
import { qk } from '@/lib/query-keys';
import { ServerQueries } from '@/lib/server-query';

export const metadata: Metadata = { title: 'Servix Compute' };

export default async function ComputeHomePage() {
  const sq = new ServerQueries();
  await sq.prefetch([
    [qk.compute.pool, '/compute/pool?refresh=0'],
    [qk.compute.policy, '/compute/policy'],
    [qk.compute.scheduler, '/compute/scheduler'],
    [qk.compute.plans(20), '/compute/plans?limit=20'],
  ]);
  return (
    <HydrationBoundary state={sq.state()}>
      <SimpleCompute page="home" />
    </HydrationBoundary>
  );
}

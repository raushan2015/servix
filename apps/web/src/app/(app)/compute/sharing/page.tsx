// Author: RAUSHAN KUMAR CHAUDHARY
import { HydrationBoundary } from '@tanstack/react-query';
import type { Metadata } from 'next';
import { SimpleCompute } from '@/features/compute/simple/simple-compute';
import { qk } from '@/lib/query-keys';
import { ServerQueries } from '@/lib/server-query';

export const metadata: Metadata = { title: 'Sharing settings' };

export default async function ComputeSharingPage() {
  const sq = new ServerQueries();
  await sq.prefetch([
    [qk.compute.pool, '/compute/pool?refresh=0'],
    [qk.compute.scheduler, '/compute/scheduler'],
    [qk.compute.policy, '/compute/policy'],
    [qk.compute.peerGrants, '/compute/peer-grants'],
  ]);
  return (
    <HydrationBoundary state={sq.state()}>
      <SimpleCompute page="sharing" />
    </HydrationBoundary>
  );
}

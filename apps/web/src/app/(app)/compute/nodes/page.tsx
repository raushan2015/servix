// Author: RAUSHAN KUMAR CHAUDHARY
import { HydrationBoundary } from '@tanstack/react-query';
import type { Metadata } from 'next';
import { ComputeNodesView } from '@/features/compute/components/compute-nodes-view';
import { qk } from '@/lib/query-keys';
import { ServerQueries } from '@/lib/server-query';

export const metadata: Metadata = { title: 'Compute Nodes' };

export default async function ComputeNodesPage() {
  const sq = new ServerQueries();
  await sq.prefetch([[qk.compute.pool, '/compute/pool?refresh=0']]);
  return (
    <HydrationBoundary state={sq.state()}>
      <ComputeNodesView />
    </HydrationBoundary>
  );
}

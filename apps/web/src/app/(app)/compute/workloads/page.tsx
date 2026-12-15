// Author: RAUSHAN KUMAR CHAUDHARY
import { HydrationBoundary } from '@tanstack/react-query';
import type { Metadata } from 'next';
import { ComputeWorkloadsView } from '@/features/compute/components/compute-workloads-view';
import { qk } from '@/lib/query-keys';
import { ServerQueries } from '@/lib/server-query';

export const metadata: Metadata = { title: 'Compute Workloads' };

export default async function ComputeWorkloadsPage() {
  const sq = new ServerQueries();
  await sq.prefetch([
    [qk.compute.workloads(100), '/compute/workloads?limit=100'],
    [qk.compute.batches(20), '/compute/batches?limit=20'],
  ]);
  return (
    <HydrationBoundary state={sq.state()}>
      <ComputeWorkloadsView />
    </HydrationBoundary>
  );
}

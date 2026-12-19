// Author: RAUSHAN KUMAR CHAUDHARY
import { HydrationBoundary } from '@tanstack/react-query';
import type { Metadata } from 'next';
import { ComputeOverviewView } from '@/features/compute/components/compute-overview-view';
import { qk } from '@/lib/query-keys';
import { ServerQueries } from '@/lib/server-query';

export const metadata: Metadata = { title: 'Compute Overview' };

export default async function ComputeOverviewPage() {
  const sq = new ServerQueries();
  await sq.prefetch([[qk.compute.builds, '/compute/github-builds'], [qk.compute.pool, '/compute/pool?refresh=0']]);
  return (
    <HydrationBoundary state={sq.state()}>
      <ComputeOverviewView />
    </HydrationBoundary>
  );
}

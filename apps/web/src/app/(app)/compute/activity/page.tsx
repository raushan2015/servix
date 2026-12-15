// Author: RAUSHAN KUMAR CHAUDHARY
import { HydrationBoundary } from '@tanstack/react-query';
import type { Metadata } from 'next';
import { ComputeActivityView } from '@/features/compute/components/compute-activity-view';
import { qk } from '@/lib/query-keys';
import { ServerQueries } from '@/lib/server-query';

export const metadata: Metadata = { title: 'Compute Activity' };

export default async function ComputeActivityPage() {
  const sq = new ServerQueries();
  await sq.prefetch([[qk.compute.protectionEvents(100), '/compute/protection/events?limit=100']]);
  return (
    <HydrationBoundary state={sq.state()}>
      <ComputeActivityView />
    </HydrationBoundary>
  );
}

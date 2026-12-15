// Author: RAUSHAN KUMAR CHAUDHARY
import { HydrationBoundary } from '@tanstack/react-query';
import type { Metadata } from 'next';
import { ComputeAllocationsView } from '@/features/compute/components/compute-allocations-view';
import { qk } from '@/lib/query-keys';
import { ServerQueries } from '@/lib/server-query';

export const metadata: Metadata = { title: 'Compute Allocations' };

export default async function ComputeAllocationsPage() {
  const sq = new ServerQueries();
  await sq.prefetch([[qk.compute.reservations(50), '/compute/reservations?limit=50']]);
  return (
    <HydrationBoundary state={sq.state()}>
      <ComputeAllocationsView />
    </HydrationBoundary>
  );
}

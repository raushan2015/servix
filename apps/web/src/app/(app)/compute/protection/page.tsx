// Author: RAUSHAN KUMAR CHAUDHARY
import { HydrationBoundary } from '@tanstack/react-query';
import type { Metadata } from 'next';
import { ComputeProtectionView } from '@/features/compute/components/compute-protection-view';
import { qk } from '@/lib/query-keys';
import { ServerQueries } from '@/lib/server-query';

export const metadata: Metadata = { title: 'Compute Production Protection' };

export default async function ComputeProtectionPage() {
  const sq = new ServerQueries();
  await sq.prefetch([
    [qk.compute.protection, '/compute/protection'],
    [qk.compute.resources, '/server/resource-manager'],
    [qk.compute.policy, '/compute/policy'],
  ]);
  return (
    <HydrationBoundary state={sq.state()}>
      <ComputeProtectionView />
    </HydrationBoundary>
  );
}

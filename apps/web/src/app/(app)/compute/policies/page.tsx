// Author: RAUSHAN KUMAR CHAUDHARY
import { HydrationBoundary } from '@tanstack/react-query';
import type { Metadata } from 'next';
import { ComputePoliciesView } from '@/features/compute/components/compute-policies-view';
import { qk } from '@/lib/query-keys';
import { ServerQueries } from '@/lib/server-query';

export const metadata: Metadata = { title: 'Compute Resource Policies' };

export default async function ComputePoliciesPage() {
  const sq = new ServerQueries();
  await sq.prefetch([
    [qk.compute.policy, '/compute/policy'],
    [qk.compute.peerGrants, '/compute/peer-grants'],
  ]);
  return (
    <HydrationBoundary state={sq.state()}>
      <ComputePoliciesView />
    </HydrationBoundary>
  );
}

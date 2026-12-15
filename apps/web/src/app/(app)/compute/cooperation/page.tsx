// Author: RAUSHAN KUMAR CHAUDHARY
import { HydrationBoundary } from '@tanstack/react-query';
import type { Metadata } from 'next';
import { ComputeCooperationView } from '@/features/compute/components/compute-cooperation-view';
import { qk } from '@/lib/query-keys';
import { ServerQueries } from '@/lib/server-query';

export const metadata: Metadata = { title: 'Compute Cooperation' };

export default async function ComputeCooperationPage() {
  const sq = new ServerQueries();
  await sq.prefetch([[qk.compute.cooperation, '/compute/cooperation']]);
  return (
    <HydrationBoundary state={sq.state()}>
      <ComputeCooperationView />
    </HydrationBoundary>
  );
}

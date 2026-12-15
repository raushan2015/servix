// Author: RAUSHAN KUMAR CHAUDHARY
import { HydrationBoundary } from '@tanstack/react-query';
import type { Metadata } from 'next';
import { ComputeSchedulerView } from '@/features/compute/components/compute-scheduler-view';
import { qk } from '@/lib/query-keys';
import { ServerQueries } from '@/lib/server-query';

export const metadata: Metadata = { title: 'Compute Scheduler' };

export default async function ComputeSchedulerPage() {
  const sq = new ServerQueries();
  await sq.prefetch([
    [qk.compute.scheduler, '/compute/scheduler'],
    [qk.compute.overload, '/compute/overload'],
  ]);
  return (
    <HydrationBoundary state={sq.state()}>
      <ComputeSchedulerView />
    </HydrationBoundary>
  );
}

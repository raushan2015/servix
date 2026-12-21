// Author: RAUSHAN KUMAR CHAUDHARY
import { HydrationBoundary } from '@tanstack/react-query';
import type { Metadata } from 'next';
import { SimpleCompute } from '@/features/compute/simple/simple-compute';
import { qk } from '@/lib/query-keys';
import { ServerQueries } from '@/lib/server-query';

export const metadata: Metadata = { title: 'Run a task' };

export default async function ComputeTasksPage() {
  const sq = new ServerQueries();
  await sq.prefetch([
    [qk.compute.builds, '/compute/github-builds'],
    [qk.compute.plans(20), '/compute/plans?limit=20'],
  ]);
  return (
    <HydrationBoundary state={sq.state()}>
      <SimpleCompute page="tasks" />
    </HydrationBoundary>
  );
}

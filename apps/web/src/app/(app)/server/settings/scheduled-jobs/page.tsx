// Author: RAUSHAN KUMAR CHAUDHARY
import { HydrationBoundary } from '@tanstack/react-query';
import type { Metadata } from 'next';
import { JobsView } from '@/features/server/settings/jobs/jobs-view';
import { qk } from '@/lib/query-keys';
import { ServerQueries } from '@/lib/server-query';

export const metadata: Metadata = { title: 'Scheduled Jobs' };

export default async function ScheduledJobsPage() {
  const sq = new ServerQueries();
  await sq.prefetch([[qk.jobs.overview, '/server/jobs']]);
  return (
    <HydrationBoundary state={sq.state()}>
      <JobsView />
    </HydrationBoundary>
  );
}

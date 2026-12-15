// Author: RAUSHAN KUMAR CHAUDHARY
import { HydrationBoundary } from '@tanstack/react-query';
import type { Metadata } from 'next';
import { TimeView } from '@/features/server/settings/time/time-view';
import { qk } from '@/lib/query-keys';
import { ServerQueries } from '@/lib/server-query';

export const metadata: Metadata = { title: 'Time Synchronization Settings' };

export default async function TimeSettingsPage() {
  const sq = new ServerQueries();
  await sq.prefetch([
    [qk.time.overview, '/server/time/overview'],
  ]);
  return (
    <HydrationBoundary state={sq.state()}>
      <TimeView />
    </HydrationBoundary>
  );
}

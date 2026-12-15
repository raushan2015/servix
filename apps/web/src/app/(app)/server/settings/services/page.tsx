// Author: RAUSHAN KUMAR CHAUDHARY
import { HydrationBoundary } from '@tanstack/react-query';
import type { Metadata } from 'next';
import { ServicesView } from '@/features/server/settings/services/services-view';
import { qk } from '@/lib/query-keys';
import { ServerQueries } from '@/lib/server-query';

export const metadata: Metadata = { title: 'Services Settings' };

export default async function ServicesSettingsPage() {
  const sq = new ServerQueries();
  await sq.prefetch([[qk.hostServices.overview, '/server/services']]);
  return (
    <HydrationBoundary state={sq.state()}>
      <ServicesView />
    </HydrationBoundary>
  );
}

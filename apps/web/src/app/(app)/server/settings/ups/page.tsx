// Author: RAUSHAN KUMAR CHAUDHARY
import { HydrationBoundary } from '@tanstack/react-query';
import type { Metadata } from 'next';
import { UpsView } from '@/features/server/settings/ups/ups-view';
import { qk } from '@/lib/query-keys';
import { ServerQueries } from '@/lib/server-query';

export const metadata: Metadata = {
  title: 'UPS - Server Settings',
};

export default async function UpsPage() {
  const sq = new ServerQueries();
  await sq.prefetch([[qk.ups.overview, '/server/ups']]);

  return (
    <HydrationBoundary state={sq.state()}>
      <UpsView />
    </HydrationBoundary>
  );
}

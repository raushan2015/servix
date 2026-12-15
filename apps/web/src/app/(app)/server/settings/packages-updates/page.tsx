// Author: RAUSHAN KUMAR CHAUDHARY
import { HydrationBoundary } from '@tanstack/react-query';
import type { Metadata } from 'next';
import { PackagesView } from '@/features/server/settings/packages/packages-view';
import { qk } from '@/lib/query-keys';
import { ServerQueries } from '@/lib/server-query';

export const metadata: Metadata = { title: 'Packages & Updates' };

export default async function PackagesSettingsPage() {
  const sq = new ServerQueries();
  await sq.prefetch([[qk.packages.overview, '/server/packages']]);
  return (
    <HydrationBoundary state={sq.state()}>
      <PackagesView />
    </HydrationBoundary>
  );
}

// Author: RAUSHAN KUMAR CHAUDHARY
import { HydrationBoundary } from '@tanstack/react-query';
import type { Metadata } from 'next';
import { NetworkView } from '@/features/server/settings/network/network-view';
import { qk } from '@/lib/query-keys';
import { ServerQueries } from '@/lib/server-query';

export const metadata: Metadata = { title: 'Network Settings' };

export default async function NetworkSettingsPage() {
  const sq = new ServerQueries();
  await sq.prefetch([[qk.network.overview, '/server/network']]);
  return (
    <HydrationBoundary state={sq.state()}>
      <NetworkView />
    </HydrationBoundary>
  );
}

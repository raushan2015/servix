// Author: RAUSHAN KUMAR CHAUDHARY
import { HydrationBoundary } from '@tanstack/react-query';
import type { Metadata } from 'next';
import { RemoteAccessView } from '@/features/server/settings/remote-access/remote-access-view';
import { qk } from '@/lib/query-keys';
import { ServerQueries } from '@/lib/server-query';

export const metadata: Metadata = { title: 'Remote Access' };

export default async function RemoteAccessPage() {
  const sq = new ServerQueries();
  await sq.prefetch([[qk.remoteAccess.overview, '/server/remote-access']]);
  return (
    <HydrationBoundary state={sq.state()}>
      <RemoteAccessView />
    </HydrationBoundary>
  );
}

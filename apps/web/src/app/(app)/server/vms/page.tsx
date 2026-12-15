// Author: RAUSHAN KUMAR CHAUDHARY
import { HydrationBoundary } from '@tanstack/react-query';
import type { Metadata } from 'next';
import { Suspense } from 'react';
import { VmsView } from '@/features/server-vms/vms-view';
import { qk } from '@/lib/query-keys';
import { ServerQueries } from '@/lib/server-query';

export const metadata: Metadata = { title: 'Virtual Machines' };

export default async function VirtualMachinesPage() {
  const sq = new ServerQueries();
  await sq.prefetch([
    [qk.vms.summary, '/server/vms/summary'],
    [qk.vms.templates, '/server/vms/templates'],
    [qk.vms.activity(10), '/server/vms/activity?limit=10'],
  ]);
  return (
    <HydrationBoundary state={sq.state()}>
      <Suspense>
        <VmsView />
      </Suspense>
    </HydrationBoundary>
  );
}

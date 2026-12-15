// Author: RAUSHAN KUMAR CHAUDHARY
import { HydrationBoundary } from '@tanstack/react-query';
import type { Metadata } from 'next';
import { Suspense } from 'react';
import { DEFAULT_SERVICE } from '@/features/systems/systems-format';
import { SystemsView } from '@/features/systems/systems-view';
import { qk } from '@/lib/query-keys';
import { ServerQueries } from '@/lib/server-query';

export const metadata: Metadata = { title: 'Systems' };

export default async function SystemsPage({ searchParams }: { searchParams: Promise<{ service?: string }> }) {
  const selected = (await searchParams).service ?? DEFAULT_SERVICE;
  const sq = new ServerQueries();
  await sq.prefetch([
    [qk.systemsOverview, '/systems/overview'],
    [qk.services, '/systems/services'],
    [qk.service(selected), `/systems/services/${encodeURIComponent(selected)}`],
    [qk.resources, '/systems/resources'],
    [qk.systemEvents(5), '/systems/events?limit=5'],
  ]);
  return (
    <HydrationBoundary state={sq.state()}>
      <Suspense>
        <SystemsView />
      </Suspense>
    </HydrationBoundary>
  );
}

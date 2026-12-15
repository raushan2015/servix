// Author: RAUSHAN KUMAR CHAUDHARY
import { HydrationBoundary } from '@tanstack/react-query';
import type { Metadata } from 'next';
import { ComputeDiagnosticsView } from '@/features/compute/components/compute-diagnostics-view';
import { qk } from '@/lib/query-keys';
import { ServerQueries } from '@/lib/server-query';

export const metadata: Metadata = { title: 'Compute Diagnostics' };

export default async function ComputeDiagnosticsPage() {
  const sq = new ServerQueries();
  await sq.prefetch([[qk.compute.diagnostics(50), '/compute/diagnostics?limit=50']]);
  return (
    <HydrationBoundary state={sq.state()}>
      <ComputeDiagnosticsView />
    </HydrationBoundary>
  );
}

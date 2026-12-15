// Author: RAUSHAN KUMAR CHAUDHARY
import { HydrationBoundary } from '@tanstack/react-query';
import type { Metadata } from 'next';
import { SecurityView } from '@/features/server/settings/security/security-view';
import { qk } from '@/lib/query-keys';
import { ServerQueries } from '@/lib/server-query';

export const metadata: Metadata = { title: 'Security Settings' };

export default async function SecuritySettingsPage() {
  const sq = new ServerQueries();
  await sq.prefetch([[qk.security.overview, '/server/security']]);
  return (
    <HydrationBoundary state={sq.state()}>
      <SecurityView />
    </HydrationBoundary>
  );
}

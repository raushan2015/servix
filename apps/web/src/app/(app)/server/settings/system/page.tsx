// Author: RAUSHAN KUMAR CHAUDHARY
import { HydrationBoundary } from '@tanstack/react-query';
import type { Metadata } from 'next';
import { SystemView } from '@/features/server/settings/system/system-view';
import { qk } from '@/lib/query-keys';
import { ServerQueries } from '@/lib/server-query';

export const metadata: Metadata = { title: 'System Settings' };

export default async function SystemSettingsPage() {
  const sq = new ServerQueries();
  await sq.prefetch([
    [qk.system.info, '/server/system'],
    [qk.system.locale, '/server/system/locale'],
    [qk.time.settings, '/server/time'],
    [qk.time.zones, '/server/time/zones'],
    [qk.boot.summary, '/server/boot'],
  ]);
  return (
    <HydrationBoundary state={sq.state()}>
      <SystemView />
    </HydrationBoundary>
  );
}

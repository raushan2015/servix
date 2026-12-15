// Author: RAUSHAN KUMAR CHAUDHARY
import { HydrationBoundary } from '@tanstack/react-query';
import type { Metadata } from 'next';
import { SettingsView } from '@/features/settings/settings-view';
import { qk } from '@/lib/query-keys';
import { requirePermission } from '@/lib/require-permission';
import { ServerQueries } from '@/lib/server-query';

export const metadata: Metadata = { title: 'Settings' };

export default async function SettingsPage() {
  await requirePermission('settings:manage');
  const sq = new ServerQueries();
  await sq.prefetch([
    [qk.settingsOverview, '/settings/overview'],
    [qk.settingsActivity(5), '/settings/activity?limit=5'],
  ]);
  return (
    <HydrationBoundary state={sq.state()}>
      <SettingsView />
    </HydrationBoundary>
  );
}

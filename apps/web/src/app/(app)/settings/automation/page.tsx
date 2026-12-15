// Author: RAUSHAN KUMAR CHAUDHARY
import { HydrationBoundary } from '@tanstack/react-query';
import type { Metadata } from 'next';
import { AutomationsView } from '@/features/automations/automations-view';
import { qk } from '@/lib/query-keys';
import { requirePermission } from '@/lib/require-permission';
import { ServerQueries } from '@/lib/server-query';

export const metadata: Metadata = { title: 'Automation' };

export default async function AutomationPage() {
  await requirePermission('automation:read');
  const sq = new ServerQueries();
  await sq.prefetch([
    [qk.automation.list({}), '/server/automations'],
    [qk.automation.capabilities, '/server/automations/capabilities'],
    [qk.automation.systemJobs, '/server/automations/system-jobs'],
    [qk.automation.templates, '/server/automations/templates'],
  ]);
  return (
    <HydrationBoundary state={sq.state()}>
      <AutomationsView />
    </HydrationBoundary>
  );
}

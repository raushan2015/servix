// Author: RAUSHAN KUMAR CHAUDHARY
import { HydrationBoundary } from '@tanstack/react-query';
import type { Metadata } from 'next';
import { AccountsView } from '@/features/server/settings/accounts/accounts-view';
import { qk } from '@/lib/query-keys';
import { ServerQueries } from '@/lib/server-query';

export const metadata: Metadata = { title: 'Users & Groups' };

export default async function UsersGroupsPage() {
  const sq = new ServerQueries();
  await sq.prefetch([[qk.accounts, '/server/accounts']]);
  return (
    <HydrationBoundary state={sq.state()}>
      <AccountsView />
    </HydrationBoundary>
  );
}

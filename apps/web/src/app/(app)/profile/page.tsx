// Author: RAUSHAN KUMAR CHAUDHARY
import { HydrationBoundary } from '@tanstack/react-query';
import type { Metadata } from 'next';
import { Suspense } from 'react';
import { ProfileView } from '@/features/profile/profile-view';
import { qk } from '@/lib/query-keys';
import { ServerQueries } from '@/lib/server-query';

export const metadata: Metadata = { title: 'User Profile' };

export default async function ProfilePage() {
  const sq = new ServerQueries();
  await sq.prefetch([
    [qk.me, '/me'],
    [qk.apiKeys, '/me/api-keys'],
  ]);
  return (
    <HydrationBoundary state={sq.state()}>
      <Suspense>
        <ProfileView />
      </Suspense>
    </HydrationBoundary>
  );
}

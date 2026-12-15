// Author: RAUSHAN KUMAR CHAUDHARY
import { HydrationBoundary } from '@tanstack/react-query';
import type { Metadata } from 'next';
import { Suspense } from 'react';
import { FilesView } from '@/features/server-files/files-view';
import { qk } from '@/lib/query-keys';
import { ServerQueries } from '@/lib/server-query';

export const metadata: Metadata = { title: 'Files' };

export default async function FilesPage({ searchParams }: { searchParams: Promise<{ path?: string }> }) {
  const sq = new ServerQueries();
  const roots = await sq.fetch<{ path: string }[]>(qk.files.roots, '/server/files/roots').catch(() => []);
  const path = (await searchParams).path ?? roots[0]?.path;
  if (path) await sq.prefetch([[qk.files.list(path), `/server/files/list?path=${encodeURIComponent(path)}`], [qk.files.storage(path), `/server/files/storage?path=${encodeURIComponent(path)}`], [qk.servers, '/server/servers']]);
  return (
    <HydrationBoundary state={sq.state()}>
      <Suspense>
        <FilesView />
      </Suspense>
    </HydrationBoundary>
  );
}

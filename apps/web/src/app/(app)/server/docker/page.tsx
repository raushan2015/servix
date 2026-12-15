// Author: RAUSHAN KUMAR CHAUDHARY
import { HydrationBoundary } from '@tanstack/react-query';
import type { Metadata } from 'next';
import { Suspense } from 'react';
import { DockerView } from '@/features/server-docker/docker-view';
import { qk } from '@/lib/query-keys';
import { ServerQueries } from '@/lib/server-query';

export const metadata: Metadata = { title: 'Docker' };

export default async function DockerPage() {
  const sq = new ServerQueries();
  await sq.prefetch([
    [qk.docker.summary, '/server/docker/summary'],
    [qk.docker.containers, '/server/docker/containers'],
    [qk.docker.images, '/server/docker/images'],
    [qk.docker.volumes, '/server/docker/volumes'],
    [qk.docker.templates, '/server/docker/templates'],
  ]);
  return (
    <HydrationBoundary state={sq.state()}>
      <Suspense>
        <DockerView />
      </Suspense>
    </HydrationBoundary>
  );
}

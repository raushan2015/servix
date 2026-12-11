'use client';

import type { JobRun, JobsOverview } from '@servix/types';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useActiveServer } from '@/features/connect/active-server-context';
import { qk } from '@/lib/query-keys';
import { serverAwareApi } from '@/lib/server-aware-api';

const K = qk.jobs;

function useRemoteJobsReady() {
  const { activeId, isRemote, activeServer, hasScope } = useActiveServer();
  const canRead =
    !isRemote ||
    (activeServer.supportsRemoteAdmin && (hasScope('automation:read') || hasScope('terminal:access')));
  return { activeId, isRemote, canRead };
}

export const useJobsOverview = () => {
  const { activeId, canRead } = useRemoteJobsReady();
  return useQuery({
    queryKey: qk.scoped(activeId, K.overview),
    queryFn: () => serverAwareApi<JobsOverview>(activeId, '/server/jobs'),
    enabled: canRead,
    refetchInterval: 30_000,
  });
};

export const useJobRuns = (id: string | null, limit = 5) => {
  const { activeId, canRead } = useRemoteJobsReady();
  return useQuery({
    queryKey: qk.scoped(activeId, K.runs(id ?? '', limit)),
    queryFn: () =>
      serverAwareApi<JobRun[]>(activeId, `/server/jobs/runs?id=${encodeURIComponent(id!)}&limit=${limit}`),
    enabled: canRead && !!id,
    refetchInterval: 15_000,
    placeholderData: keepPreviousData,
  });
};

export const useJobOutput = (id: string | null, run: string | null) => {
  const { activeId, canRead } = useRemoteJobsReady();
  return useQuery({
    queryKey: qk.scoped(activeId, K.output(id ?? '', run ?? '')),
    queryFn: () =>
      serverAwareApi<{ text: string; truncated: boolean }>(activeId, `/server/jobs/output?id=${id}&run=${run}`),
    enabled: canRead && !!id && !!run,
    retry: false,
  });
};

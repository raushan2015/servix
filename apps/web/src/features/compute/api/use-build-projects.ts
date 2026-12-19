// Author: RAUSHAN KUMAR CHAUDHARY
import type { CiRepository } from '@servix/types';
import { useQuery } from '@tanstack/react-query';
import { qk } from '@/lib/query-keys';
import { useServerApi } from '@/lib/use-server-api';

export function useBuildProjects(open: boolean) {
  const { api, isRemote } = useServerApi();
  return useQuery({
    queryKey: qk.compute.projects,
    queryFn: () => api<CiRepository[]>('/compute/github-builds/repositories'),
    enabled: open && !isRemote,
    staleTime: 60000,
    retry: false,
  });
}

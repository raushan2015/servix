// Author: RAUSHAN KUMAR CHAUDHARY
import type { CiRepository } from '@servix/types';
import { useQuery } from '@tanstack/react-query';
import { qk } from '@/lib/query-keys';
import { useMobileServerApi } from '@/lib/use-server-api';

export function useBuildProjects(serverId: string, open: boolean) {
  const { api, isRemotePeer } = useMobileServerApi(serverId);
  return useQuery({
    queryKey: qk(serverId).compute.projects,
    queryFn: () => api<CiRepository[]>('/compute/github-builds/repositories'),
    enabled: open && !isRemotePeer,
    staleTime: 60000,
    retry: false,
  });
}

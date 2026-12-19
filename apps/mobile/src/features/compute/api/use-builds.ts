// Author: RAUSHAN KUMAR CHAUDHARY
import type { CiView } from '@servix/types';
import { useQuery } from '@tanstack/react-query';
import { qk } from '@/lib/query-keys';
import { useMobileServerApi } from '@/lib/use-server-api';

export function useBuilds(serverId: string) {
  const { api, isRemotePeer } = useMobileServerApi(serverId);
  return useQuery({
    queryKey: qk(serverId).compute.builds,
    queryFn: () => api<CiView>('/compute/github-builds'),
    enabled: !isRemotePeer,
    refetchInterval: 10000,
    retry: false,
  });
}

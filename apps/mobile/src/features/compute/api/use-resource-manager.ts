// Author: RAUSHAN KUMAR CHAUDHARY
import type { ResourceManagerView } from '@servix/types';
import { useQuery } from '@tanstack/react-query';
import { qk } from '@/lib/query-keys';
import { useMobileServerApi } from '@/lib/use-server-api';

export function useResourceManager(serverId: string) {
  const { api, isRemotePeer } = useMobileServerApi(serverId);
  return useQuery({
    queryKey: qk(serverId).compute.resources,
    queryFn: () => api<ResourceManagerView>('/server/resource-manager'),
    enabled: !isRemotePeer,
    refetchInterval: 15000,
    retry: false,
  });
}

// Author: RAUSHAN KUMAR CHAUDHARY
import type { ResourceManagerView } from '@servix/types';
import { useQuery } from '@tanstack/react-query';
import { qk } from '@/lib/query-keys';
import { useServerApi } from '@/lib/use-server-api';

export function useResourceManager() {
  const { api, isRemote } = useServerApi();
  return useQuery({
    queryKey: qk.compute.resources,
    queryFn: () => api<ResourceManagerView>('/server/resource-manager'),
    enabled: !isRemote,
    refetchInterval: 15000,
    retry: false,
  });
}

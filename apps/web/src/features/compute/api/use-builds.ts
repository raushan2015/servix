// Author: RAUSHAN KUMAR CHAUDHARY
import type { CiView } from '@servix/types';
import { useQuery } from '@tanstack/react-query';
import { qk } from '@/lib/query-keys';
import { useServerApi } from '@/lib/use-server-api';

export function useBuilds() {
  const { api, isRemote } = useServerApi();
  return useQuery({
    queryKey: qk.compute.builds,
    queryFn: () => api<CiView>('/compute/github-builds'),
    enabled: !isRemote,
    refetchInterval: 10000,
    retry: false,
  });
}

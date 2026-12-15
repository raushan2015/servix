// Author: RAUSHAN KUMAR CHAUDHARY
import { useQuery } from '@tanstack/react-query';
import type { TimeSyncOverview } from '@servix/types';
import { qk } from '@/lib/query-keys';
import { useServerApi } from '@/lib/use-server-api';

/** The Time Synchronization page's own overview (per-server stats, logs, intervals). */
export function useTimeOverview() {
  const { activeId, api, key } = useServerApi();
  return useQuery({
    queryKey: key(qk.time.overview),
    queryFn: () => api<TimeSyncOverview>('/server/time/overview'),
    refetchInterval: 30_000,
    enabled: !!activeId,
  });
}

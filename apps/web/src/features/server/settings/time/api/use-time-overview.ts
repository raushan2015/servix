import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { qk } from '@/lib/query-keys';
import type { TimeSyncOverview } from '@servix/types';

/** The Time Synchronization page's own overview (per-server stats, logs, intervals). */
export function useTimeOverview() {
  return useQuery({
    queryKey: qk.time.overview,
    queryFn: () => api<TimeSyncOverview>('/server/time/overview'),
    refetchInterval: 30_000,
  });
}

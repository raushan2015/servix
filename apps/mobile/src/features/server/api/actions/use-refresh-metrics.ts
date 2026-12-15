// Author: RAUSHAN KUMAR CHAUDHARY
import type { HostOverview } from '@servix/types';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { serverApi } from '@/lib/api';
import { qk } from '@/lib/query-keys';

/** Refresh Metrics — the agent re-detects hardware and re-reads SMART. */
export function useRefreshMetrics(serverId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => serverApi<HostOverview>(serverId, '/server/refresh', { method: 'POST' }),
    onSuccess: (overview) => {
      qc.setQueryData(qk(serverId).serverOverview, overview);
      void qc.invalidateQueries({ queryKey: [serverId, 'server'] });
    },
  });
}

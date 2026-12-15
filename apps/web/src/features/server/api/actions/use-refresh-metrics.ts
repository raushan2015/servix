// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { HostOverview } from '@servix/types';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { qk } from '@/lib/query-keys';

/** Refresh Metrics — the agent re-detects hardware and re-reads SMART. */
export function useRefreshMetrics() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api<HostOverview>('/server/refresh', { method: 'POST' }),
    onSuccess: (o) => {
      qc.setQueryData(qk.serverOverview, o);
      void qc.invalidateQueries({ queryKey: ['server'] });
    },
  });
}

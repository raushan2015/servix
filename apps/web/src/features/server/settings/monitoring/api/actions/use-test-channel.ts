'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { qk } from '@/lib/query-keys';

/** Real connectivity test: the agent fetches the configured webhook URL. */
export function useTestChannel() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api<{ ok: boolean; ms: number; message: string }>('/server/monitoring/channels/test', { method: 'POST', body: JSON.stringify({ id }) }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: qk.monitoring.overview }),
  });
}

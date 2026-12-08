'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { qk } from '@/lib/query-keys';

/** The systemd units the Monitored Services table watches. */
export function useSaveMonitored() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (units: string[]) => api('/server/monitoring/services', { method: 'POST', body: JSON.stringify({ units }) }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: qk.monitoring.overview }),
  });
}

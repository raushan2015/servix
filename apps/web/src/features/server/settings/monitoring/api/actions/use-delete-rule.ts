'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { qk } from '@/lib/query-keys';

export function useDeleteRule() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api('/server/monitoring/rules/delete', { method: 'POST', body: JSON.stringify({ id }) }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: qk.monitoring.overview }),
  });
}

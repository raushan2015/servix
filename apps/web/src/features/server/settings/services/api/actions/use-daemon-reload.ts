'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { invalidateServices } from '../invalidate';

/** systemctl daemon-reload (after unit files change). */
export function useDaemonReload() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api<{ ok: true }>('/server/services/daemon-reload', { method: 'POST', body: '{}' }),
    onSuccess: () => invalidateServices(qc),
  });
}

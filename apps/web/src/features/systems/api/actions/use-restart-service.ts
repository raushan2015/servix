// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';

/** Restart — restarts the container that runs the service (API, worker, PostgreSQL, Redis). */
export function useRestartService() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (key: string) => api<{ ok: true; container: string; self: boolean }>(`/systems/services/${key}/restart`, { method: 'POST' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['systems'] }),
  });
}

'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { invalidateSecurity } from '../invalidate';

/** Reload the firewall rules. */
export function useReloadFirewall() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api<{ ok: true }>('/server/security/firewall/reload', { method: 'POST', body: '{}' }),
    onSuccess: () => invalidateSecurity(qc),
  });
}

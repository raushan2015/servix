'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateAutomations } from '../invalidate';

export function useDeleteAutomation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      withStepUp(() => api<{ ok: true }>(`/server/automations/${encodeURIComponent(id)}`, { method: 'DELETE' })),
    onSuccess: () => invalidateAutomations(qc),
  });
}

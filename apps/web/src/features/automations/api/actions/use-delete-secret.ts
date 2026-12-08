'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateAutomations } from '../invalidate';

export function useDeleteSecret() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (secretId: string) =>
      withStepUp(() => api<{ ok: true }>(`/server/automations/secrets/${encodeURIComponent(secretId)}`, { method: 'DELETE' })),
    onSuccess: () => invalidateAutomations(qc),
  });
}

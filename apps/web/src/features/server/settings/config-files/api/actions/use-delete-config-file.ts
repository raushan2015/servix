'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateServerSettings } from '../../../invalidate-settings';

/** Delete a file under /etc (a copy stays in History). */
export function useDeleteConfigFile() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { path: string }) => withStepUp(() => api<{ ok: true }>('/server/config-files/delete', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateServerSettings(qc),
  });
}

'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { ADVANCED_KEY } from '../queries';

/** Apply kernel parameters now and keep them across reboots. */
export function useSetKernelParams() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { changes: Record<string, string> }) => withStepUp(() => api<{ ok: true; applied: string[] }>('/server/settings/advanced/params', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ADVANCED_KEY });
      void qc.invalidateQueries({ queryKey: ['activity'] });
    },
  });
}

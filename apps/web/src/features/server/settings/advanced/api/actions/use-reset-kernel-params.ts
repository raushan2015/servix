'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { ADVANCED_KEY } from '../queries';

/** Drop every persisted value and reload the distribution's defaults. */
export function useResetKernelParams() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: Record<string, never>) => withStepUp(() => api<{ ok: true }>('/server/settings/advanced/reset', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ADVANCED_KEY });
      void qc.invalidateQueries({ queryKey: ['activity'] });
    },
  });
}

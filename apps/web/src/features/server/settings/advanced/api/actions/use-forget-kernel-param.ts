'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { ADVANCED_KEY } from '../queries';

/** Stop persisting one kernel parameter. */
export function useForgetKernelParam() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { key: string }) => withStepUp(() => api<{ ok: true }>('/server/settings/advanced/params/remove', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ADVANCED_KEY });
      void qc.invalidateQueries({ queryKey: ['activity'] });
    },
  });
}

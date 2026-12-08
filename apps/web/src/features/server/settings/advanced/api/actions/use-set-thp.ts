'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { ADVANCED_KEY } from '../queries';

/** Set the transparent huge pages mode (until the next reboot). */
export function useSetThp() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { mode: string }) => withStepUp(() => api<{ ok: true }>('/server/settings/advanced/thp', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ADVANCED_KEY });
      void qc.invalidateQueries({ queryKey: ['activity'] });
    },
  });
}

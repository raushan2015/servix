'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { ADVANCED_KEY } from '../queries';

/** Flush pending writes and drop the page cache. */
export function useDropCaches() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: Record<string, never>) => withStepUp(() => api<{ ok: true; freedBytes: number }>('/server/settings/advanced/cache/clear', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ADVANCED_KEY });
      void qc.invalidateQueries({ queryKey: ['activity'] });
    },
  });
}

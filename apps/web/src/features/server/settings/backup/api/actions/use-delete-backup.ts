'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';

/** Delete one backup archive or snapshot. */
export function useDeleteBackup() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { id: string; source: string }) => withStepUp(() => api<{ ok: true }>('/server/backup/delete', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['server', 'backup'] });
      void qc.invalidateQueries({ queryKey: ['activity'] });
    },
  });
}

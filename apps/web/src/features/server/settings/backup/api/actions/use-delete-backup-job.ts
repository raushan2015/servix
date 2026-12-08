'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';

/** Delete a backup job; the archives it wrote stay. */
export function useDeleteBackupJob() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { id: string }) => withStepUp(() => api<{ ok: true }>('/server/backup/jobs/delete', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['server', 'backup'] });
      void qc.invalidateQueries({ queryKey: ['activity'] });
    },
  });
}

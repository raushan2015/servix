'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';

/** Pause or resume a backup job's schedule. */
export function useSetBackupJobActive() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { id: string; active: boolean }) => withStepUp(() => api<{ ok: true }>('/server/backup/jobs/active', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['server', 'backup'] });
      void qc.invalidateQueries({ queryKey: ['activity'] });
    },
  });
}

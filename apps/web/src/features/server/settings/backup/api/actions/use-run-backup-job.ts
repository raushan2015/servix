'use client';

import type { HostTask } from '@servix/types';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';

/** Run a backup job now (background task with a live log). */
export function useRunBackupJob() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { id: string }) => withStepUp(() => api<HostTask>('/server/backup/jobs/run', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['server', 'backup'] });
      void qc.invalidateQueries({ queryKey: ['activity'] });
    },
  });
}

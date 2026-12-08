'use client';

import type { HostTask } from '@servix/types';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';

/** Restore one backup archive or snapshot (background task). */
export function useRestoreBackup() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { id: string; source: string }) => withStepUp(() => api<HostTask>('/server/backup/restore', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['server', 'backup'] });
      void qc.invalidateQueries({ queryKey: ['activity'] });
    },
  });
}

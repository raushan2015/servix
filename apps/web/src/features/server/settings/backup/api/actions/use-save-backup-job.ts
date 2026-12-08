'use client';

import type { BackupJobDef } from '@servix/types';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';

/** Create a backup job, or change the one with this id. */
export function useSaveBackupJob() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: Pick<BackupJobDef, 'name' | 'sources' | 'destination' | 'schedule' | 'time' | 'weekday' | 'keep' | 'active'> & { id?: string }) => withStepUp(() => api<BackupJobDef>('/server/backup/jobs', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['server', 'backup'] });
      void qc.invalidateQueries({ queryKey: ['activity'] });
    },
  });
}

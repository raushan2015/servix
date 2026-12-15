// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { BackupJobDef } from '@servix/types';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateBackup } from '../invalidate';

/** Create a backup job, or change the one with this id. */
export function useSaveBackupJob() {
  return useScopedMutation<Pick<BackupJobDef, 'name' | 'sources' | 'destination' | 'schedule' | 'time' | 'weekday' | 'keep' | 'active'> & { id?: string }, BackupJobDef>(
    (serverId, input) =>
      serverAwareApi<BackupJobDef>(serverId, '/server/backup/jobs', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: input.name,
        remoteActionLabel: `Save backup job ${input.name}`,
      }),
    (qc, serverId) => invalidateBackup(qc, serverId),
  );
}

// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { HostTask } from '@servix/types';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateBackup } from '../invalidate';

/** Take a snapshot with the host's tool, or run the first active backup job. */
export function useCreateBackup() {
  return useScopedMutation<Record<string, never>, HostTask>(
    (serverId, input) =>
      serverAwareApi<HostTask>(serverId, '/server/backup/create', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: 'backup',
        remoteActionLabel: 'Create backup / snapshot',
      }),
    (qc, serverId) => invalidateBackup(qc, serverId),
  );
}

// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateLvm } from '../invalidate';

/** Put a logical volume back to a snapshot; later changes are lost. */
export function useRollbackLvmSnapshot() {
  return useScopedMutation<{ group: string; volume: string }, unknown>(
    (serverId, input) =>
      serverAwareApi<unknown>(serverId, '/server/backup/lvm/volume/rollback', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: `${input.group}/${input.volume}`,
        remoteActionLabel: `Rollback LVM snapshot ${input.group}/${input.volume}`,
      }),
    (qc, serverId) => invalidateLvm(qc, serverId),
  );
}

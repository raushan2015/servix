// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateLvm } from '../invalidate';

/** Delete an empty volume group and free its drives. */
export function useDeleteLvmGroup() {
  return useScopedMutation<{ group: string }, unknown>(
    (serverId, input) =>
      serverAwareApi<unknown>(serverId, '/server/backup/lvm/group/delete', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: input.group,
        remoteActionLabel: `Delete LVM group ${input.group}`,
      }),
    (qc, serverId) => invalidateLvm(qc, serverId),
  );
}

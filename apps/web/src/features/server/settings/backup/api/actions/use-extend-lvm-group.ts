// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateLvm } from '../invalidate';

/** Add a free drive to a volume group (it is erased). */
export function useExtendLvmGroup() {
  return useScopedMutation<{ group: string; device: string }, unknown>(
    (serverId, input) =>
      serverAwareApi<unknown>(serverId, '/server/backup/lvm/group/extend', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: `${input.group} (${input.device})`,
        remoteActionLabel: `Extend LVM group ${input.group} with ${input.device}`,
      }),
    (qc, serverId) => invalidateLvm(qc, serverId),
  );
}

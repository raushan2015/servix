// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateLvm } from '../invalidate';

/** Create a volume group from free drives (they are erased). */
export function useCreateLvmGroup() {
  return useScopedMutation<{ name: string; devices: string[] }, { name: string }>(
    (serverId, input) =>
      serverAwareApi<{ name: string }>(serverId, '/server/backup/lvm/group/create', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: input.name,
        remoteActionLabel: `Create LVM group ${input.name}`,
      }),
    (qc, serverId) => invalidateLvm(qc, serverId),
  );
}

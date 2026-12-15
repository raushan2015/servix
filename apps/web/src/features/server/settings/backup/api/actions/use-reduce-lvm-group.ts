// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { HostTask } from '@servix/types';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateLvm } from '../invalidate';

/** Take a drive out of a volume group; its data moves to the others first (background task). */
export function useReduceLvmGroup() {
  return useScopedMutation<{ group: string; device: string }, HostTask>(
    (serverId, input) =>
      serverAwareApi<HostTask>(serverId, '/server/backup/lvm/group/reduce', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: `${input.group} (${input.device})`,
        remoteActionLabel: `Remove drive ${input.device} from LVM group ${input.group}`,
      }),
    (qc, serverId) => invalidateLvm(qc, serverId),
  );
}

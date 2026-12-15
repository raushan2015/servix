// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { HostTask } from '@servix/types';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateBtrfs } from '../invalidate';

/** Put a free drive in the place of one of the volume, or of a missing one (background task). */
export function useReplaceBtrfsDrive() {
  return useScopedMutation<{ uuid: string; name: string; device: string; target?: string; devid?: number }, HostTask>(
    (serverId, input) =>
      serverAwareApi<HostTask>(serverId, '/server/backup/btrfs/device/replace', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: `${input.name} (${input.device})`,
        remoteActionLabel: `Replace Btrfs drive in ${input.name} with ${input.device}`,
      }),
    (qc, serverId) => invalidateBtrfs(qc, serverId),
  );
}

// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateBtrfs } from '../invalidate';

/** Wipe every drive of an unmounted volume. */
export function useDeleteBtrfsVolume() {
  return useScopedMutation<{ uuid: string; name: string }, unknown>(
    (serverId, input) =>
      serverAwareApi<unknown>(serverId, '/server/backup/btrfs/delete', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: input.name,
        remoteActionLabel: `Delete Btrfs volume ${input.name}`,
      }),
    (qc, serverId) => invalidateBtrfs(qc, serverId),
  );
}

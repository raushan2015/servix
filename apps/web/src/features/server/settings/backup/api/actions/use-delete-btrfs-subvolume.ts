// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateBtrfs } from '../invalidate';

/** Delete a subvolume or snapshot with everything in it. */
export function useDeleteBtrfsSubvolume() {
  return useScopedMutation<{ uuid: string; name: string; path: string }, unknown>(
    (serverId, input) =>
      serverAwareApi<unknown>(serverId, '/server/backup/btrfs/subvolume/delete', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: input.path,
        remoteActionLabel: `Delete Btrfs subvolume ${input.path}`,
      }),
    (qc, serverId) => invalidateBtrfs(qc, serverId),
  );
}

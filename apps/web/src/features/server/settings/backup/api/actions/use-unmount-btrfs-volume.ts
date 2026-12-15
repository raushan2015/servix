// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateBtrfs } from '../invalidate';

/** Unmount a volume. */
export function useUnmountBtrfsVolume() {
  return useScopedMutation<{ uuid: string; name: string }, unknown>(
    (serverId, input) =>
      serverAwareApi<unknown>(serverId, '/server/backup/btrfs/unmount', {
        method: 'POST',
        body: JSON.stringify(input),
        targetResource: input.name,
        remoteActionLabel: `Unmount Btrfs volume ${input.name}`,
      }),
    (qc, serverId) => invalidateBtrfs(qc, serverId),
  );
}

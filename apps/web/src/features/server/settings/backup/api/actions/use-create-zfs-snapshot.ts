// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateZfs } from '../invalidate';

/** Take a snapshot of a dataset. */
export function useCreateZfsSnapshot() {
  return useScopedMutation<{ dataset: string; name?: string }, { name: string }>(
    (serverId, input) =>
      serverAwareApi<{ name: string }>(serverId, '/server/backup/zfs/snapshot/create', {
        method: 'POST',
        body: JSON.stringify(input),
        targetResource: input.dataset,
        remoteActionLabel: `Snapshot ZFS dataset ${input.dataset}`,
      }),
    (qc, serverId) => invalidateZfs(qc, serverId),
  );
}

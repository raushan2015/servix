// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateZfs } from '../invalidate';

/** Destroy a dataset with everything in it and its snapshots. */
export function useDestroyZfsDataset() {
  return useScopedMutation<{ dataset: string }, unknown>(
    (serverId, input) =>
      serverAwareApi<unknown>(serverId, '/server/backup/zfs/dataset/destroy', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: input.dataset,
        remoteActionLabel: `Destroy ZFS dataset ${input.dataset}`,
      }),
    (qc, serverId) => invalidateZfs(qc, serverId),
  );
}

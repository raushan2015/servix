// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateZfs } from '../invalidate';

/** Create a dataset: a folder of the pool with its own limit, compression and snapshots. */
export function useCreateZfsDataset() {
  return useScopedMutation<{ parent: string; name: string; compression?: string; quotaBytes?: number | null }, { name: string }>(
    (serverId, input) =>
      serverAwareApi<{ name: string }>(serverId, '/server/backup/zfs/dataset/create', {
        method: 'POST',
        body: JSON.stringify(input),
        targetResource: `${input.parent}/${input.name}`,
        remoteActionLabel: `Create ZFS dataset ${input.parent}/${input.name}`,
      }),
    (qc, serverId) => invalidateZfs(qc, serverId),
  );
}

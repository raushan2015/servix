// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateZfs } from '../invalidate';

/** Change the size limit or the compression of a dataset. */
export function useUpdateZfsDataset() {
  return useScopedMutation<{ dataset: string; compression?: string; quotaBytes?: number | null }, unknown>(
    (serverId, input) =>
      serverAwareApi<unknown>(serverId, '/server/backup/zfs/dataset/update', {
        method: 'POST',
        body: JSON.stringify(input),
        targetResource: input.dataset,
        remoteActionLabel: `Update ZFS dataset ${input.dataset}`,
      }),
    (qc, serverId) => invalidateZfs(qc, serverId),
  );
}

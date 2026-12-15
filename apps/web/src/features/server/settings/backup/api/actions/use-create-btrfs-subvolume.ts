// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateBtrfs } from '../invalidate';

/** Create a subvolume. */
export function useCreateBtrfsSubvolume() {
  return useScopedMutation<{ uuid: string; name: string; path: string }, unknown>(
    (serverId, input) =>
      serverAwareApi<unknown>(serverId, '/server/backup/btrfs/subvolume/create', {
        method: 'POST',
        body: JSON.stringify(input),
        targetResource: input.path,
        remoteActionLabel: `Create Btrfs subvolume ${input.path}`,
      }),
    (qc, serverId) => invalidateBtrfs(qc, serverId),
  );
}

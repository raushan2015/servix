// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateBtrfs } from '../invalidate';

/** Mount a volume (and at every start of the server). */
export function useMountBtrfsVolume() {
  return useScopedMutation<{ uuid: string; name: string; mountPoint?: string }, { mountPoint: string }>(
    (serverId, input) =>
      serverAwareApi<{ mountPoint: string }>(serverId, '/server/backup/btrfs/mount', {
        method: 'POST',
        body: JSON.stringify(input),
        targetResource: input.name,
        remoteActionLabel: `Mount Btrfs volume ${input.name}`,
      }),
    (qc, serverId) => invalidateBtrfs(qc, serverId),
  );
}

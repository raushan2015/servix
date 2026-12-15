// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateBtrfs } from '../invalidate';

/** Take a snapshot of a subvolume, or of the top level of the volume. */
export function useSnapshotBtrfsSubvolume() {
  return useScopedMutation<{ uuid: string; name: string; source?: string; path?: string; readOnly?: boolean }, { path: string }>(
    (serverId, input) =>
      serverAwareApi<{ path: string }>(serverId, '/server/backup/btrfs/subvolume/snapshot', {
        method: 'POST',
        body: JSON.stringify(input),
        targetResource: input.source ?? input.name,
        remoteActionLabel: `Snapshot Btrfs ${input.source ?? input.name}`,
      }),
    (qc, serverId) => invalidateBtrfs(qc, serverId),
  );
}

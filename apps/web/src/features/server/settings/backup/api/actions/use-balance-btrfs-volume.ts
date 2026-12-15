// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { BtrfsProfile, HostTask } from '@servix/types';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateBtrfs } from '../invalidate';

/** Spread the data evenly over the drives, or convert the volume to another profile (background task). */
export function useBalanceBtrfsVolume() {
  return useScopedMutation<{ uuid: string; name: string; profile?: BtrfsProfile }, HostTask>(
    (serverId, input) =>
      serverAwareApi<HostTask>(serverId, '/server/backup/btrfs/balance', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: input.name,
        remoteActionLabel: `Balance Btrfs volume ${input.name}`,
      }),
    (qc, serverId) => invalidateBtrfs(qc, serverId),
  );
}

// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { BtrfsProfile } from '@servix/types';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateBtrfs } from '../invalidate';

/** Build a new Btrfs volume from free drives (they are erased) and mount it. */
export function useCreateBtrfsVolume() {
  return useScopedMutation<{ label: string; profile: BtrfsProfile; devices: string[]; mountPoint?: string }, { uuid: string; mountPoint: string }>(
    (serverId, input) =>
      serverAwareApi<{ uuid: string; mountPoint: string }>(serverId, '/server/backup/btrfs/create', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: input.label,
        remoteActionLabel: `Create Btrfs volume ${input.label}`,
      }),
    (qc, serverId) => invalidateBtrfs(qc, serverId),
  );
}

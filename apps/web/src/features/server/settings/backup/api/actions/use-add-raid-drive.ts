// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateRaid } from '../invalidate';

/** Add a free drive to an array: it replaces a missing drive or waits as a spare. */
export function useAddRaidDrive() {
  return useScopedMutation<{ array: string; device: string }, unknown>(
    (serverId, input) =>
      serverAwareApi<unknown>(serverId, '/server/backup/raid/add', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: `${input.array} (${input.device})`,
        remoteActionLabel: `Add drive ${input.device} to RAID ${input.array}`,
      }),
    (qc, serverId) => invalidateRaid(qc, serverId),
  );
}

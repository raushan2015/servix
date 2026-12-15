// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateRaid } from '../invalidate';

/** Take a failed or spare drive out of an array. */
export function useRemoveRaidDrive() {
  return useScopedMutation<{ array: string; device: string }, unknown>(
    (serverId, input) =>
      serverAwareApi<unknown>(serverId, '/server/backup/raid/remove', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: `${input.array} (${input.device})`,
        remoteActionLabel: `Remove drive ${input.device} from RAID ${input.array}`,
      }),
    (qc, serverId) => invalidateRaid(qc, serverId),
  );
}

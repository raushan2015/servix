// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateRaid } from '../invalidate';

/** Mark a drive of an array as failed, before taking it out. */
export function useFailRaidDrive() {
  return useScopedMutation<{ array: string; device: string }, unknown>(
    (serverId, input) =>
      serverAwareApi<unknown>(serverId, '/server/backup/raid/fail', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: `${input.array} (${input.device})`,
        remoteActionLabel: `Fail RAID drive ${input.device} in ${input.array}`,
      }),
    (qc, serverId) => invalidateRaid(qc, serverId),
  );
}

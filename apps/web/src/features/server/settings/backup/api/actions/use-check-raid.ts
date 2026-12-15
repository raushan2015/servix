// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateRaid } from '../invalidate';

/** Start a consistency check (scrub) of an array. */
export function useCheckRaid() {
  return useScopedMutation<{ array: string }, unknown>(
    (serverId, input) =>
      serverAwareApi<unknown>(serverId, '/server/backup/raid/check', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: input.array,
        remoteActionLabel: `Check RAID array ${input.array}`,
      }),
    (qc, serverId) => invalidateRaid(qc, serverId),
  );
}

// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateRaid } from '../invalidate';

/** Stop an array and free its drives; what it stored is lost. */
export function useDeleteRaid() {
  return useScopedMutation<{ array: string }, unknown>(
    (serverId, input) =>
      serverAwareApi<unknown>(serverId, '/server/backup/raid/delete', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: input.array,
        remoteActionLabel: `Delete RAID array ${input.array}`,
      }),
    (qc, serverId) => invalidateRaid(qc, serverId),
  );
}

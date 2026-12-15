// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { RaidLevel } from '@servix/types';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateRaid } from '../invalidate';

/** Build a new RAID array from free drives (they are erased). */
export function useCreateRaid() {
  return useScopedMutation<{ level: RaidLevel; devices: string[] }, { name: string }>(
    (serverId, input) =>
      serverAwareApi<{ name: string }>(serverId, '/server/backup/raid/create', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: `raid-${input.level}`,
        remoteActionLabel: `Create RAID ${input.level} array`,
      }),
    (qc, serverId) => invalidateRaid(qc, serverId),
  );
}

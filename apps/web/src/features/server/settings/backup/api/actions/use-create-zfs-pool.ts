// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { ZfsLayout } from '@servix/types';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateZfs } from '../invalidate';

/** Build a new ZFS pool from free drives (they are erased). */
export function useCreateZfsPool() {
  return useScopedMutation<{ name: string; layout: ZfsLayout; devices: string[]; mountPoint?: string }, { name: string; mountPoint: string }>(
    (serverId, input) =>
      serverAwareApi<{ name: string; mountPoint: string }>(serverId, '/server/backup/zfs/create', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: input.name,
        remoteActionLabel: `Create ZFS pool ${input.name}`,
      }),
    (qc, serverId) => invalidateZfs(qc, serverId),
  );
}

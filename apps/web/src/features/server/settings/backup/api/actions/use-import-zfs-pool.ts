// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateZfs } from '../invalidate';

/** Bring a pool found on the drives into use. */
export function useImportZfsPool() {
  return useScopedMutation<{ id: string; name: string; force?: boolean }, unknown>(
    (serverId, input) =>
      serverAwareApi<unknown>(serverId, '/server/backup/zfs/import', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: input.name,
        remoteActionLabel: `Import ZFS pool ${input.name}`,
      }),
    (qc, serverId) => invalidateZfs(qc, serverId),
  );
}

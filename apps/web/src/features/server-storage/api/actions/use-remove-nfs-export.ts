// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateStorage } from '../invalidate';

/** Stop sharing a folder over NFS (the folder stays). */
export function useRemoveNfsExport() {
  return useScopedMutation<{ path: string }, unknown>(
    (serverId, input) =>
      serverAwareApi<unknown>(serverId, '/server/storage/nfs-exports/remove', {
        method: 'POST',
        body: JSON.stringify(input),
        targetResource: input.path,
        remoteActionLabel: `Remove NFS export ${input.path}`,
      }),
    (qc, serverId) => invalidateStorage(qc, serverId),
  );
}

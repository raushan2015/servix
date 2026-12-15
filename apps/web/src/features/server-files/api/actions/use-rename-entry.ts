// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateFiles } from '../invalidate';

/** Rename a file or folder. */
export function useRenameEntry() {
  return useScopedMutation<{ path: string; name: string }, { path: string }>(
    (serverId, input) =>
      serverAwareApi<{ path: string }>(serverId, '/server/files/rename', {
        method: 'POST',
        body: JSON.stringify(input),
        targetResource: input.path,
        remoteActionLabel: `Rename ${input.path} to ${input.name}`,
      }),
    (qc, serverId) => invalidateFiles(qc, serverId),
  );
}

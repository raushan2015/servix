// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateFiles } from '../invalidate';

/** Copy into another folder. */
export function useCopyEntry() {
  return useScopedMutation<{ path: string; to: string }, { path: string }>(
    (serverId, input) =>
      serverAwareApi<{ path: string }>(serverId, '/server/files/copy', {
        method: 'POST',
        body: JSON.stringify(input),
        targetResource: `${input.path} → ${input.to}`,
        remoteActionLabel: `Copy ${input.path} to ${input.to}`,
      }),
    (qc, serverId) => invalidateFiles(qc, serverId),
  );
}

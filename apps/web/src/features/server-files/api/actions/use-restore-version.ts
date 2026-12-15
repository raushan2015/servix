// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateFiles } from '../invalidate';

/** Restore an earlier version. */
export function useRestoreVersion() {
  return useScopedMutation<{ path: string; version: string }, { ok: true }>(
    (serverId, input) =>
      serverAwareApi<{ ok: true }>(serverId, '/server/files/restore', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: input.path,
        remoteActionLabel: `Restore previous version of ${input.path}`,
      }),
    (qc, serverId) => invalidateFiles(qc, serverId),
  );
}

// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateFiles } from '../invalidate';

/** Delete (files keep a restorable version). */
export function useDeleteEntry() {
  return useScopedMutation<string, { ok: true }>(
    (serverId, path) =>
      serverAwareApi<{ ok: true }>(serverId, '/server/files/delete', {
        method: 'POST',
        body: JSON.stringify({ path }),
        requiresStepUp: true,
        targetResource: path,
        remoteActionLabel: `Delete ${path}`,
      }),
    (qc, serverId) => invalidateFiles(qc, serverId),
  );
}

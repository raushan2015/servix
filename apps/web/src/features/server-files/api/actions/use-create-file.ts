// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateFiles } from '../invalidate';

/** New File (empty). */
export function useCreateFile() {
  return useScopedMutation<string, { ok: true }>(
    (serverId, path) =>
      serverAwareApi<{ ok: true }>(serverId, '/server/files/create', {
        method: 'POST',
        body: JSON.stringify({ path }),
        targetResource: path,
        remoteActionLabel: `Create file ${path}`,
      }),
    (qc, serverId) => invalidateFiles(qc, serverId),
  );
}

// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { NfsExportClient, NfsSquash } from '@servix/types';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateStorage } from '../invalidate';

/** Share a folder over NFS, or change who may mount it. */
export function useSaveNfsExport() {
  return useScopedMutation<{ path: string; clients: NfsExportClient[]; squash: NfsSquash; create?: boolean }, unknown>(
    (serverId, input) =>
      serverAwareApi<unknown>(serverId, '/server/storage/nfs-exports/save', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: input.path,
        remoteActionLabel: `Save NFS export ${input.path}`,
      }),
    (qc, serverId) => invalidateStorage(qc, serverId),
  );
}

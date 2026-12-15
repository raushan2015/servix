// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { StorageOverview } from '@servix/types';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateStorage } from '../invalidate';

/** Look for newly attached drives. */
export function useRescanDrives() {
  return useScopedMutation<void, StorageOverview>(
    (serverId) =>
      serverAwareApi<StorageOverview>(serverId, '/server/storage/rescan', {
        method: 'POST',
        targetResource: 'storage',
        remoteActionLabel: 'Rescan drives',
      }),
    (qc, serverId) => invalidateStorage(qc, serverId),
  );
}

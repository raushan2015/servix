// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateStorage } from '../invalidate';

/** Unmount and lock an encrypted drive. */
export function useLockDrive() {
  return useScopedMutation<{ device: string }, unknown>(
    (serverId, input) =>
      serverAwareApi<unknown>(serverId, '/server/storage/encrypted/lock', {
        method: 'POST',
        body: JSON.stringify(input),
        targetResource: input.device,
        remoteActionLabel: `Lock drive ${input.device}`,
      }),
    (qc, serverId) => invalidateStorage(qc, serverId),
  );
}

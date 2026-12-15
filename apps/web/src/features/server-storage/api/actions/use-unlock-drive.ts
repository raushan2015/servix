// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateStorage } from '../invalidate';

/** Open an encrypted drive with its passphrase and mount it. */
export function useUnlockDrive() {
  return useScopedMutation<{ device: string; passphrase: string }, { mountPoint: string | null }>(
    (serverId, input) =>
      serverAwareApi<{ mountPoint: string | null }>(serverId, '/server/storage/encrypted/unlock', {
        method: 'POST',
        body: JSON.stringify(input),
        targetResource: input.device,
        remoteActionLabel: `Unlock drive ${input.device}`,
      }),
    (qc, serverId) => invalidateStorage(qc, serverId),
  );
}

// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateStorage } from '../invalidate';

/** Lock an encrypted drive and wipe it: the data is gone and the drive is free again. */
export function useEraseEncryptedDrive() {
  return useScopedMutation<{ device: string }, unknown>(
    (serverId, input) =>
      serverAwareApi<unknown>(serverId, '/server/storage/encrypted/erase', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: input.device,
        remoteActionLabel: `Erase encrypted drive ${input.device}`,
      }),
    (qc, serverId) => invalidateStorage(qc, serverId),
  );
}

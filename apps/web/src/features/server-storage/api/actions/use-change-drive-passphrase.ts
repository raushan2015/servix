// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateStorage } from '../invalidate';

/** Replace the passphrase of an encrypted drive. */
export function useChangeDrivePassphrase() {
  return useScopedMutation<{ device: string; current: string; next: string }, unknown>(
    (serverId, input) =>
      serverAwareApi<unknown>(serverId, '/server/storage/encrypted/passphrase', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: input.device,
        remoteActionLabel: `Change encryption passphrase on ${input.device}`,
      }),
    (qc, serverId) => invalidateStorage(qc, serverId),
  );
}

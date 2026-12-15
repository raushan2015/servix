// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateStorage } from '../invalidate';

/** Have the server unlock a drive by itself at start-up (with a key file), or stop. */
export function useSetAutoUnlock() {
  return useScopedMutation<{ device: string; on: boolean; passphrase?: string }, unknown>(
    (serverId, input) =>
      serverAwareApi<unknown>(serverId, '/server/storage/encrypted/auto-unlock', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: input.device,
        remoteActionLabel: `${input.on ? 'Enable' : 'Disable'} auto-unlock for ${input.device}`,
      }),
    (qc, serverId) => invalidateStorage(qc, serverId),
  );
}

// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateStorage } from '../invalidate';

/** Make a swap file, switch it on and keep it on after a restart. */
export function useAddSwapFile() {
  return useScopedMutation<{ path?: string; sizeBytes: number }, { path: string }>(
    (serverId, input) =>
      serverAwareApi<{ path: string }>(serverId, '/server/storage/swap/add', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: input.path ?? 'swapfile',
        remoteActionLabel: `Create swap file ${input.path ?? ''}`.trim(),
      }),
    (qc, serverId) => invalidateStorage(qc, serverId),
  );
}

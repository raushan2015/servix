// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateStorage } from '../invalidate';

/** How readily the kernel swaps, now and after a restart. */
export function useSetSwappiness() {
  return useScopedMutation<{ value: number }, { ok: true }>(
    (serverId, input) =>
      serverAwareApi<{ ok: true }>(serverId, '/server/storage/swap/swappiness', {
        method: 'POST',
        body: JSON.stringify(input),
        targetResource: 'swap',
        remoteActionLabel: `Set swappiness to ${input.value}`,
      }),
    (qc, serverId) => invalidateStorage(qc, serverId),
  );
}

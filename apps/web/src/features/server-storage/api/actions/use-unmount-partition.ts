// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { unmountPartitionSchema } from '@servix/validation';
import type { z } from 'zod';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateStorage } from '../invalidate';

/** Unmount a filesystem. */
export function useUnmountPartition() {
  return useScopedMutation<z.input<typeof unmountPartitionSchema>, { ok: true }>(
    (serverId, input) =>
      serverAwareApi<{ ok: true }>(serverId, '/server/storage/unmount', {
        method: 'POST',
        body: JSON.stringify(input),
        targetResource: input.device,
        remoteActionLabel: `Unmount ${input.device}`,
      }),
    (qc, serverId) => invalidateStorage(qc, serverId),
  );
}

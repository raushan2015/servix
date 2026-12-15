// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { mountPartitionSchema } from '@servix/validation';
import type { z } from 'zod';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateStorage } from '../invalidate';

/** Mount a filesystem under /mnt, /media or /srv. */
export function useMountPartition() {
  return useScopedMutation<z.input<typeof mountPartitionSchema>, { mountPoint: string }>(
    (serverId, input) =>
      serverAwareApi<{ mountPoint: string }>(serverId, '/server/storage/mount', {
        method: 'POST',
        body: JSON.stringify(input),
        targetResource: input.device,
        remoteActionLabel: `Mount ${input.device}`,
      }),
    (qc, serverId) => invalidateStorage(qc, serverId),
  );
}

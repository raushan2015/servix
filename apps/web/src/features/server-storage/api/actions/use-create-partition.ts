// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { StoragePartition } from '@servix/types';
import type { createPartitionSchema } from '@servix/validation';
import type { z } from 'zod';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateStorage } from '../invalidate';

/** New partition in the largest free gap (optionally formatted). */
export function useCreatePartition() {
  return useScopedMutation<z.input<typeof createPartitionSchema>, StoragePartition>(
    (serverId, input) =>
      serverAwareApi<StoragePartition>(serverId, '/server/storage/partitions', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: input.disk,
        remoteActionLabel: `Create partition on ${input.disk}`,
      }),
    (qc, serverId) => invalidateStorage(qc, serverId),
  );
}

// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { storageDeviceSchema } from '@servix/validation';
import type { z } from 'zod';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateStorage } from '../invalidate';

/** Delete an unmounted partition. */
export function useDeletePartition() {
  return useScopedMutation<z.input<typeof storageDeviceSchema>, { ok: true }>(
    (serverId, input) =>
      serverAwareApi<{ ok: true }>(serverId, '/server/storage/partitions/delete', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: input.device,
        remoteActionLabel: `Delete partition ${input.device}`,
      }),
    (qc, serverId) => invalidateStorage(qc, serverId),
  );
}

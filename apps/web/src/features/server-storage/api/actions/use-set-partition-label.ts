// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { partitionLabelSchema } from '@servix/validation';
import type { z } from 'zod';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateStorage } from '../invalidate';

/** Rename a filesystem label. */
export function useSetPartitionLabel() {
  return useScopedMutation<z.input<typeof partitionLabelSchema>, { ok: true }>(
    (serverId, input) =>
      serverAwareApi<{ ok: true }>(serverId, '/server/storage/label', {
        method: 'POST',
        body: JSON.stringify(input),
        targetResource: input.device,
        remoteActionLabel: `Set label on ${input.device}`,
      }),
    (qc, serverId) => invalidateStorage(qc, serverId),
  );
}

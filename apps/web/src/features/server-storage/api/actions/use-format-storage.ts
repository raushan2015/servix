// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { formatStorageSchema } from '@servix/validation';
import type { z } from 'zod';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateStorage } from '../invalidate';

/** Format a partition or a whole drive. */
export function useFormatStorage() {
  return useScopedMutation<z.input<typeof formatStorageSchema>, { device: string }>(
    (serverId, input) =>
      serverAwareApi<{ device: string }>(serverId, '/server/storage/format', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: input.device,
        remoteActionLabel: `Format ${input.device}`,
      }),
    (qc, serverId) => invalidateStorage(qc, serverId),
  );
}

// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { ExecResult } from '@servix/types';
import type { storageDeviceSchema } from '@servix/validation';
import type { z } from 'zod';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateStorage } from '../invalidate';

/** Read-only filesystem check. */
export function useCheckFilesystem() {
  return useScopedMutation<z.input<typeof storageDeviceSchema>, ExecResult>(
    (serverId, input) =>
      serverAwareApi<ExecResult>(serverId, '/server/storage/check', {
        method: 'POST',
        body: JSON.stringify(input),
        targetResource: input.device,
        remoteActionLabel: `Check filesystem on ${input.device}`,
      }),
    (qc, serverId) => invalidateStorage(qc, serverId),
  );
}

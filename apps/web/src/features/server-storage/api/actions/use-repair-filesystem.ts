// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { ExecResult } from '@servix/types';
import type { storageDeviceSchema } from '@servix/validation';
import type { z } from 'zod';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateStorage } from '../invalidate';

/** Filesystem check that fixes errors. */
export function useRepairFilesystem() {
  return useScopedMutation<z.input<typeof storageDeviceSchema>, ExecResult>(
    (serverId, input) =>
      serverAwareApi<ExecResult>(serverId, '/server/storage/repair', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: input.device,
        remoteActionLabel: `Repair filesystem on ${input.device}`,
      }),
    (qc, serverId) => invalidateStorage(qc, serverId),
  );
}

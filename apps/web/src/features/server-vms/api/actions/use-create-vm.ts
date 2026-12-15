// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { VmTask } from '@servix/types';
import type { z } from 'zod';
import type { createVmSchema } from '@servix/validation';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateVms } from '../invalidate';

/** Create a VM; returns the background task. */
export function useCreateVm() {
  return useScopedMutation<z.input<typeof createVmSchema>, VmTask>(
    (serverId, input) =>
      serverAwareApi<VmTask>(serverId, '/server/vms', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: input.name,
        remoteActionLabel: `Create VM ${input.name}`,
      }),
    (qc, serverId) => invalidateVms(qc, serverId),
  );
}

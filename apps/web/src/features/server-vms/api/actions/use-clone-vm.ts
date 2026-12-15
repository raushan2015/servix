// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { VmTask } from '@servix/types';
import type { cloneVmSchema } from '@servix/validation';
import type { z } from 'zod';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateVms } from '../invalidate';

/** Copy a shut-down VM in the background (progress shows in the tasks toast). */
export function useCloneVm() {
  return useScopedMutation<z.input<typeof cloneVmSchema>, VmTask>(
    (serverId, input) =>
      serverAwareApi<VmTask>(serverId, '/server/vms/clone', {
        method: 'POST',
        body: JSON.stringify(input),
        targetResource: input.name,
        remoteActionLabel: `Clone VM ${input.name} to ${input.newName}`,
      }),
    (qc, serverId) => invalidateVms(qc, serverId),
  );
}

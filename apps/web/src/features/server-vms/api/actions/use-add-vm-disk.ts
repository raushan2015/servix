// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { addVmDiskSchema } from '@servix/validation';
import type { z } from 'zod';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateVms } from '../invalidate';

/** Create an empty disk and attach it to the VM. */
export function useAddVmDisk() {
  return useScopedMutation<z.input<typeof addVmDiskSchema>, { target: string; live: boolean }>(
    (serverId, input) =>
      serverAwareApi<{ target: string; live: boolean }>(serverId, '/server/vms/disks', {
        method: 'POST',
        body: JSON.stringify(input),
        targetResource: input.name,
        remoteActionLabel: `Add disk to VM ${input.name}`,
      }),
    (qc, serverId) => invalidateVms(qc, serverId),
  );
}

// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { resizeVmDiskSchema } from '@servix/validation';
import type { z } from 'zod';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateVms } from '../invalidate';

/** Make a disk of the VM larger. */
export function useResizeVmDisk() {
  return useScopedMutation<z.input<typeof resizeVmDiskSchema>, { ok: true }>(
    (serverId, input) =>
      serverAwareApi<{ ok: true }>(serverId, '/server/vms/disks/resize', {
        method: 'POST',
        body: JSON.stringify(input),
        targetResource: `${input.name}:${input.target}`,
        remoteActionLabel: `Resize disk ${input.target} on VM ${input.name}`,
      }),
    (qc, serverId) => invalidateVms(qc, serverId),
  );
}

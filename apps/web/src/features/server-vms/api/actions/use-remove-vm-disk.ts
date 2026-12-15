// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { removeVmDiskSchema } from '@servix/validation';
import type { z } from 'zod';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateVms } from '../invalidate';

/** Detach a disk from the VM; optionally delete its file. */
export function useRemoveVmDisk() {
  return useScopedMutation<z.input<typeof removeVmDiskSchema>, { live: boolean; deleted: boolean }>(
    (serverId, input) =>
      serverAwareApi<{ live: boolean; deleted: boolean }>(serverId, '/server/vms/disks/remove', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: `${input.name}:${input.target}`,
        remoteActionLabel: `Remove disk ${input.target} from VM ${input.name}`,
      }),
    (qc, serverId) => invalidateVms(qc, serverId),
  );
}

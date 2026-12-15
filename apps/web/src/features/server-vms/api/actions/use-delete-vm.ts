// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { z } from 'zod';
import type { undefineVmSchema } from '@servix/validation';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateVms } from '../invalidate';

/** Delete a stopped VM, optionally with its disks. */
export function useDeleteVm() {
  return useScopedMutation<z.input<typeof undefineVmSchema>, { ok: true }>(
    (serverId, input) =>
      serverAwareApi<{ ok: true }>(serverId, '/server/vms/delete', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: input.name,
        remoteActionLabel: `Delete VM ${input.name}`,
      }),
    (qc, serverId) => invalidateVms(qc, serverId),
  );
}

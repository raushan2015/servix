// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { z } from 'zod';
import type { editVmSchema } from '@servix/validation';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateVms } from '../invalidate';

/** Edit VM: write the VM's definition anew from the whole form (live = false: it waits for the next full shutdown and start). */
export function useEditVm() {
  return useScopedMutation<z.input<typeof editVmSchema>, { ok: true; live: boolean }>(
    (serverId, input) =>
      serverAwareApi<{ ok: true; live: boolean }>(serverId, '/server/vms/edit', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: input.name,
        remoteActionLabel: `Update VM configuration for ${input.name}`,
      }),
    (qc, serverId) => invalidateVms(qc, serverId),
  );
}

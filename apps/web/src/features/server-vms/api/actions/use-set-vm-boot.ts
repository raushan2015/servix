// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { vmBootSchema } from '@servix/validation';
import type { z } from 'zod';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateVms } from '../invalidate';

/** Set what a VM starts from, in order. */
export function useSetVmBoot() {
  return useScopedMutation<z.input<typeof vmBootSchema>, { ok: true }>(
    (serverId, input) =>
      serverAwareApi<{ ok: true }>(serverId, '/server/vms/boot', {
        method: 'POST',
        body: JSON.stringify(input),
        targetResource: input.name,
        remoteActionLabel: `Update boot order for VM ${input.name}`,
      }),
    (qc, serverId) => invalidateVms(qc, serverId),
  );
}

// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { vmMediaSchema } from '@servix/validation';
import type { z } from 'zod';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateVms } from '../invalidate';

/** Put an ISO in the VM's CD drive, or eject it (isoPath null). */
export function useSetVmMedia() {
  return useScopedMutation<z.input<typeof vmMediaSchema>, { live: boolean }>(
    (serverId, input) =>
      serverAwareApi<{ live: boolean }>(serverId, '/server/vms/media', {
        method: 'POST',
        body: JSON.stringify(input),
        targetResource: input.name,
        remoteActionLabel: `Change CD media on VM ${input.name}`,
      }),
    (qc, serverId) => invalidateVms(qc, serverId),
  );
}

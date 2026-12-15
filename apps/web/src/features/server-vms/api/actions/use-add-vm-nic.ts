// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { addVmNicSchema } from '@servix/validation';
import type { z } from 'zod';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateVms } from '../invalidate';

/** Add a network card to a VM. */
export function useAddVmNic() {
  return useScopedMutation<z.input<typeof addVmNicSchema>, { mac: string | null; live: boolean }>(
    (serverId, input) =>
      serverAwareApi<{ mac: string | null; live: boolean }>(serverId, '/server/vms/nics', {
        method: 'POST',
        body: JSON.stringify(input),
        targetResource: input.name,
        remoteActionLabel: `Add network interface to VM ${input.name}`,
      }),
    (qc, serverId) => invalidateVms(qc, serverId),
  );
}

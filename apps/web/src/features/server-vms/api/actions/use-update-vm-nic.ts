// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { updateVmNicSchema } from '@servix/validation';
import type { z } from 'zod';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateVms } from '../invalidate';

/** Move a VM's network card to another network, change its type, or plug / unplug its cable. */
export function useUpdateVmNic() {
  return useScopedMutation<z.input<typeof updateVmNicSchema>, { live: boolean }>(
    (serverId, input) =>
      serverAwareApi<{ live: boolean }>(serverId, '/server/vms/nics/update', {
        method: 'POST',
        body: JSON.stringify(input),
        targetResource: input.name,
        remoteActionLabel: `Update network card on VM ${input.name}`,
      }),
    (qc, serverId) => invalidateVms(qc, serverId),
  );
}

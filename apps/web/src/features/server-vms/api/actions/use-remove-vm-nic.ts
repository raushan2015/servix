// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { removeVmNicSchema } from '@servix/validation';
import type { z } from 'zod';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateVms } from '../invalidate';

/** Remove a network card from a VM. */
export function useRemoveVmNic() {
  return useScopedMutation<z.input<typeof removeVmNicSchema>, { live: boolean }>(
    (serverId, input) =>
      serverAwareApi<{ live: boolean }>(serverId, '/server/vms/nics/remove', {
        method: 'POST',
        body: JSON.stringify(input),
        targetResource: input.name,
        remoteActionLabel: `Remove network card from VM ${input.name}`,
      }),
    (qc, serverId) => invalidateVms(qc, serverId),
  );
}

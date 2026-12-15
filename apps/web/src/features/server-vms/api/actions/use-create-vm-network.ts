// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { z } from 'zod';
import type { vmNetworkSchema } from '@servix/validation';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateVms } from '../invalidate';

/** Add a NAT network with DHCP. */
export function useCreateVmNetwork() {
  return useScopedMutation<z.input<typeof vmNetworkSchema>, { ok: true }>(
    (serverId, input) =>
      serverAwareApi<{ ok: true }>(serverId, '/server/vms/networks', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: input.name,
        remoteActionLabel: `Create VM network ${input.name}`,
      }),
    (qc, serverId) => invalidateVms(qc, serverId),
  );
}

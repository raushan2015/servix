// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { z } from 'zod';
import type { vmNetworkActionSchema } from '@servix/validation';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateVms } from '../invalidate';

/** Start / stop / autostart a network. */
export function useVmNetworkAction() {
  return useScopedMutation<z.input<typeof vmNetworkActionSchema>, { ok: true }>(
    (serverId, input) =>
      serverAwareApi<{ ok: true }>(serverId, '/server/vms/networks/action', {
        method: 'POST',
        body: JSON.stringify(input),
        targetResource: input.name,
        remoteActionLabel: `${input.action} VM network ${input.name}`,
      }),
    (qc, serverId) => invalidateVms(qc, serverId),
  );
}

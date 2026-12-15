// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { z } from 'zod';
import type { poolActionSchema } from '@servix/validation';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateVms } from '../invalidate';

/** Start / stop / refresh a storage pool. */
export function useStoragePoolAction() {
  return useScopedMutation<z.input<typeof poolActionSchema>, { ok: true }>(
    (serverId, input) =>
      serverAwareApi<{ ok: true }>(serverId, '/server/vms/pools/action', {
        method: 'POST',
        body: JSON.stringify(input),
        targetResource: input.name,
        remoteActionLabel: `${input.action} storage pool ${input.name}`,
      }),
    (qc, serverId) => invalidateVms(qc, serverId),
  );
}

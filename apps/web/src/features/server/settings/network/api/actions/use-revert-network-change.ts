// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { netChangeIdSchema } from '@servix/validation';
import type { z } from 'zod';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateNetwork } from '../invalidate';

/** Undo a network change now. */
export function useRevertNetworkChange() {
  return useScopedMutation<z.input<typeof netChangeIdSchema>, { ok: true }>(
    (serverId, input) =>
      serverAwareApi<{ ok: true }>(serverId, '/server/network/revert', {
        method: 'POST',
        body: JSON.stringify(input),
        targetResource: input.id,
        remoteActionLabel: 'Revert pending network change',
      }),
    (qc, serverId) => invalidateNetwork(qc, serverId),
  );
}

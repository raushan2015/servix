// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { netChangeIdSchema } from '@servix/validation';
import type { z } from 'zod';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateNetwork } from '../invalidate';

/** Keep a network change: this browser can still reach the server. */
export function useConfirmNetworkChange() {
  return useScopedMutation<z.input<typeof netChangeIdSchema>, { ok: true }>(
    (serverId, input) =>
      serverAwareApi<{ ok: true }>(serverId, '/server/network/confirm', {
        method: 'POST',
        body: JSON.stringify(input),
        targetResource: input.id,
        remoteActionLabel: 'Confirm network change',
      }),
    (qc, serverId) => invalidateNetwork(qc, serverId),
  );
}

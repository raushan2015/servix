// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { interfaceNameSchema } from '@servix/validation';
import type { z } from 'zod';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateNetwork } from '../invalidate';

/** Take an interface down and up again. */
export function useRestartInterface() {
  return useScopedMutation<z.input<typeof interfaceNameSchema>, { ok: true }>(
    (serverId, input) =>
      serverAwareApi<{ ok: true }>(serverId, '/server/network/restart', {
        method: 'POST',
        body: JSON.stringify(input),
        targetResource: input.name,
        remoteActionLabel: `Restart interface ${input.name} (may temporarily disrupt remote connection)`,
      }),
    (qc, serverId) => invalidateNetwork(qc, serverId),
  );
}

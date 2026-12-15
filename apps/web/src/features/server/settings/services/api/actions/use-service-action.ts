// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { serviceActionSchema } from '@servix/validation';
import type { z } from 'zod';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateServices } from '../invalidate';

/** Start, stop, restart or reload a service. */
export function useServiceAction() {
  return useScopedMutation<z.input<typeof serviceActionSchema>, { ok: true }>(
    (serverId, input) =>
      serverAwareApi<{ ok: true }>(serverId, '/server/services/action', {
        method: 'POST',
        body: JSON.stringify(input),
        targetResource: input.name,
        remoteActionLabel: `${input.action} service ${input.name}`,
      }),
    (qc, serverId) => invalidateServices(qc, serverId),
  );
}

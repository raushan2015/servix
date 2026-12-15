// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { serviceNameQuery } from '@servix/validation';
import type { z } from 'zod';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateServices } from '../invalidate';

/** Delete a service created here. */
export function useDeleteService() {
  return useScopedMutation<z.input<typeof serviceNameQuery>, { ok: true }>(
    (serverId, input) =>
      serverAwareApi<{ ok: true }>(serverId, '/server/services/delete', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: input.name,
        remoteActionLabel: `Delete service ${input.name}`,
      }),
    (qc, serverId) => invalidateServices(qc, serverId),
  );
}

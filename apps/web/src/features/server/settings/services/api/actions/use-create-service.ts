// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { customServiceSchema } from '@servix/validation';
import type { z } from 'zod';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateServices } from '../invalidate';

/** Create a systemd service for a program (Custom Service / templates). */
export function useCreateService() {
  return useScopedMutation<z.input<typeof customServiceSchema>, { ok: true; name: string }>(
    (serverId, input) =>
      serverAwareApi<{ ok: true; name: string }>(serverId, '/server/services/create', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: input.name,
      }),
    (qc, serverId) => invalidateServices(qc, serverId),
  );
}

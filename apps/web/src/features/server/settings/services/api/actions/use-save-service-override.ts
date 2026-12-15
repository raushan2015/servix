// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { serviceOverrideSchema } from '@servix/validation';
import type { z } from 'zod';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateServices } from '../invalidate';

/** Save or remove a service's drop-in override. */
export function useSaveServiceOverride() {
  return useScopedMutation<z.input<typeof serviceOverrideSchema>, { ok: true; path: string }>(
    (serverId, input) =>
      serverAwareApi<{ ok: true; path: string }>(serverId, '/server/services/override', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: input.name,
      }),
    (qc, serverId) => invalidateServices(qc, serverId),
  );
}

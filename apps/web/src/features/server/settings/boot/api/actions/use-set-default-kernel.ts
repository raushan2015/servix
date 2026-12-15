// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { bootDefaultSchema } from '@servix/validation';
import type { z } from 'zod';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateBoot } from '../invalidate';

/** Boot this entry by default (Set Default). */
export function useSetDefaultKernel() {
  return useScopedMutation<z.input<typeof bootDefaultSchema>, { ok: true }>(
    (serverId, input) =>
      serverAwareApi<{ ok: true }>(serverId, '/server/boot/default', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: input.entryId,
        remoteActionLabel: `Set default kernel ${input.entryId}`,
      }),
    (qc, serverId) => invalidateBoot(qc, serverId),
  );
}

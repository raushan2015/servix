// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { kernelModuleSchema } from '@servix/validation';
import type { z } from 'zod';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateBoot } from '../invalidate';

/** Load or unload a kernel module. */
export function useKernelModule() {
  return useScopedMutation<z.input<typeof kernelModuleSchema>, { ok: true }>(
    (serverId, input) =>
      serverAwareApi<{ ok: true }>(serverId, '/server/boot/modules', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: input.name,
        remoteActionLabel: `${input.action} kernel module ${input.name}`,
      }),
    (qc, serverId) => invalidateBoot(qc, serverId),
  );
}

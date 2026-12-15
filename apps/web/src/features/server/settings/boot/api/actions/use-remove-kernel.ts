// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { kernelRemoveSchema } from '@servix/validation';
import type { z } from 'zod';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateBoot } from '../invalidate';

/** Remove an installed kernel (never the running one). */
export function useRemoveKernel() {
  return useScopedMutation<z.input<typeof kernelRemoveSchema>, { output: string }>(
    (serverId, input) =>
      serverAwareApi<{ output: string }>(serverId, '/server/boot/kernels/remove', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: input.version,
        remoteActionLabel: `Remove kernel ${input.version}`,
      }),
    (qc, serverId) => invalidateBoot(qc, serverId),
  );
}

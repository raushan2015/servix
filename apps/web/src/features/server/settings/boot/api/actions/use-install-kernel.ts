// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { kernelInstallSchema } from '@servix/validation';
import type { z } from 'zod';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateBoot } from '../invalidate';

/** Install a kernel package with the server's package manager. */
export function useInstallKernel() {
  return useScopedMutation<z.input<typeof kernelInstallSchema>, { output: string }>(
    (serverId, input) =>
      serverAwareApi<{ output: string }>(serverId, '/server/boot/kernels/install', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: input.package,
        remoteActionLabel: `Install kernel ${input.package}`,
      }),
    (qc, serverId) => invalidateBoot(qc, serverId),
  );
}

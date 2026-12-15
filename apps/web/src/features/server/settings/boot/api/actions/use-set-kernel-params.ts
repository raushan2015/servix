// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { BootloaderConfig } from '@servix/types';
import type { kernelParamsSchema } from '@servix/validation';
import type { z } from 'zod';
import { qk } from '@/lib/query-keys';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateBoot } from '../invalidate';

/** Kernel boot parameters for every kernel or one. */
export function useSetKernelParams() {
  return useScopedMutation<z.input<typeof kernelParamsSchema>, BootloaderConfig>(
    (serverId, input) =>
      serverAwareApi<BootloaderConfig>(serverId, '/server/boot/params', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: input.kernel ?? 'all-kernels',
        remoteActionLabel: `Save kernel parameters${input.kernel ? ` for ${input.kernel}` : ''}`,
      }),
    (qc, serverId, cfg) => {
      qc.setQueryData(qk.scoped(serverId, qk.boot.bootloader), cfg);
      return invalidateBoot(qc, serverId);
    },
  );
}

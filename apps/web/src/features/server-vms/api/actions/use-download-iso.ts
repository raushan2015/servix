// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { VmTask } from '@servix/types';
import type { z } from 'zod';
import type { downloadIsoSchema } from '@servix/validation';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateVms } from '../invalidate';

/** Download an ISO into a pool in the background. */
export function useDownloadIso() {
  return useScopedMutation<z.input<typeof downloadIsoSchema>, VmTask>(
    (serverId, input) =>
      serverAwareApi<VmTask>(serverId, '/server/vms/isos/download', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: input.template ?? input.url ?? input.pool,
        remoteActionLabel: `Download ISO ${input.template ?? input.url ?? input.pool}`,
      }),
    (qc, serverId) => invalidateVms(qc, serverId),
  );
}

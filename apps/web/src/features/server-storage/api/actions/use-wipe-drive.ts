// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { storageDiskSchema } from '@servix/validation';
import type { z } from 'zod';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateStorage } from '../invalidate';

/** Erase every partition and signature on a drive. */
export function useWipeDrive() {
  return useScopedMutation<z.input<typeof storageDiskSchema>, { ok: true }>(
    (serverId, input) =>
      serverAwareApi<{ ok: true }>(serverId, '/server/storage/wipe', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: input.disk,
        remoteActionLabel: `Wipe drive ${input.disk}`,
      }),
    (qc, serverId) => invalidateStorage(qc, serverId),
  );
}

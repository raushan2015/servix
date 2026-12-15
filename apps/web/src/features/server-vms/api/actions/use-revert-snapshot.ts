// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { z } from 'zod';
import type { snapshotSchema } from '@servix/validation';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateVms } from '../invalidate';

/** Roll a VM back to a snapshot. */
export function useRevertSnapshot() {
  return useScopedMutation<z.input<typeof snapshotSchema>, { ok: true }>(
    (serverId, input) =>
      serverAwareApi<{ ok: true }>(serverId, '/server/vms/snapshots/revert', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: `${input.name}@${input.snapshot}`,
        remoteActionLabel: `Revert VM ${input.name} to snapshot ${input.snapshot}`,
      }),
    (qc, serverId) => invalidateVms(qc, serverId),
  );
}

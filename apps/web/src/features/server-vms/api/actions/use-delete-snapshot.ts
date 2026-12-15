// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { z } from 'zod';
import type { snapshotSchema } from '@servix/validation';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateVms } from '../invalidate';

/** Delete a snapshot. */
export function useDeleteSnapshot() {
  return useScopedMutation<z.input<typeof snapshotSchema>, { ok: true }>(
    (serverId, input) =>
      serverAwareApi<{ ok: true }>(serverId, '/server/vms/snapshots/delete', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: `${input.name}@${input.snapshot}`,
        remoteActionLabel: `Delete snapshot ${input.snapshot} of VM ${input.name}`,
      }),
    (qc, serverId) => invalidateVms(qc, serverId),
  );
}

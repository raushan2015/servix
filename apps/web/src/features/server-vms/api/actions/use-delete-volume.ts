// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { z } from 'zod';
import type { deleteVolumeSchema } from '@servix/validation';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateVms } from '../invalidate';

/** Delete an ISO or disk volume. */
export function useDeleteVolume() {
  return useScopedMutation<z.input<typeof deleteVolumeSchema>, { ok: true }>(
    (serverId, input) =>
      serverAwareApi<{ ok: true }>(serverId, '/server/vms/volumes/delete', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: `${input.pool}/${input.name}`,
        remoteActionLabel: `Delete volume ${input.name} from pool ${input.pool}`,
      }),
    (qc, serverId) => invalidateVms(qc, serverId),
  );
}

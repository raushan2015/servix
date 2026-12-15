// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { driveAliasSchema } from '@servix/validation';
import type { z } from 'zod';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateStorage } from '../invalidate';

/** Friendly name for a drive. */
export function useRenameDrive() {
  return useScopedMutation<z.input<typeof driveAliasSchema>, { ok: true }>(
    (serverId, input) =>
      serverAwareApi<{ ok: true }>(serverId, '/server/storage/alias', {
        method: 'POST',
        body: JSON.stringify(input),
        targetResource: input.name,
        remoteActionLabel: `Rename drive ${input.name}`,
      }),
    (qc, serverId) => invalidateStorage(qc, serverId),
  );
}

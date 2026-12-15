// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { logCustomPathSchema } from '@servix/validation';
import type { z } from 'zod';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateLogs } from '../invalidate';

/** Stop watching a custom log file. */
export function useRemoveLogFile() {
  return useScopedMutation<z.input<typeof logCustomPathSchema>, { ok: true }>(
    (serverId, input) =>
      serverAwareApi<{ ok: true }>(serverId, '/server/logs/custom/remove', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: input.path,
        remoteActionLabel: `Remove custom log ${input.path}`,
      }),
    (qc, serverId) => invalidateLogs(qc, serverId),
  );
}

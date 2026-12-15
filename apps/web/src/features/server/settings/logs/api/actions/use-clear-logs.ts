// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { logSourceSchema } from '@servix/validation';
import type { z } from 'zod';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateLogs } from '../invalidate';

/** Delete Logs: empty the selected log. */
export function useClearLogs() {
  return useScopedMutation<z.input<typeof logSourceSchema>, { ok: true }>(
    (serverId, input) =>
      serverAwareApi<{ ok: true }>(serverId, '/server/logs/clear', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: input.source,
        remoteActionLabel: `Clear logs for ${input.source}`,
      }),
    (qc, serverId) => invalidateLogs(qc, serverId),
  );
}

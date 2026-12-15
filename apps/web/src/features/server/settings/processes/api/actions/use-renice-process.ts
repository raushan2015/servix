// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { processReniceSchema } from '@servix/validation';
import type { z } from 'zod';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateProcesses } from '../invalidate';

/** Change a process priority (nice). */
export function useReniceProcess() {
  return useScopedMutation<z.input<typeof processReniceSchema>, { ok: true }>(
    (serverId, input) =>
      serverAwareApi<{ ok: true }>(serverId, '/server/processes/renice', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: `PID ${input.pid}`,
        remoteActionLabel: `Renice PID ${input.pid} to nice ${input.nice}`,
      }),
    (qc, serverId) => invalidateProcesses(qc, serverId),
  );
}
